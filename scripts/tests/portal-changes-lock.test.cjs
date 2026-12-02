/* eslint-disable @typescript-eslint/no-require-imports */
// Prazo das alterações pelo Portal do Atleta: até o fechamento do último lote (07/03/2027).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createLoader } = require('./_srcLoader.cjs');

const BEFORE = '2027-03-07T23:59:00-03:00';
const AFTER = '2027-03-08T00:00:00-03:00';

const nextMocks = {
  'next/headers': { cookies: async () => ({}) },
  'next/navigation': { redirect: () => {} },
  '@/lib/prisma': { prisma: {} },
};

function portalAuthAt(now) {
  return createLoader({ mocks: nextMocks, now })('src/lib/portalAuth.ts');
}

async function run({ transfer = false, role = 'PARTICIPANT', now = BEFORE, lotId = 'blackWeek' } = {}) {
  const participant = { id: 'athlete', fullName: 'Old Athlete', birthDate: '01/01/1990', tshirtSize: 'Camiseta M', email: 'athlete@example.com', teamId: 'team1', order: { modalityId: 'competicao', lotId } };
  const writes = [];
  const portalAuth = portalAuthAt(now);
  const load = createLoader({
    now,
    mocks: {
      ...nextMocks,
      'next/server': { NextResponse: { json: (body, options) => ({ body, status: options?.status ?? 200 }) } },
      '@/lib/portalAuth': { ...portalAuth, requirePortalUser: async () => ({ id: 'user', email: participant.email, role }), createPasswordToken: async () => ({ token: 't', expiresAt: new Date() }), portalBaseUrl: () => 'https://example.com' },
      '@/lib/email': { sendPortalPasswordSetupEmail: async () => {} },
      '@/lib/prisma': { prisma: {
        participant: { findFirst: async () => participant, update: async ({ data }) => { writes.push(data); Object.assign(participant, data); return participant; } },
        participantChangeLog: { create: async () => { writes.push('log'); return {}; } },
        portalUser: { upsert: async () => ({ requiresPasswordSetup: false, passwordHash: 'existing' }) },
        $transaction: async (ops) => Promise.all(ops),
      } },
    },
  });
  const route = load(`src/app/api/portal/participants/[id]/${transfer ? 'transfer/' : ''}route.ts`);
  const body = transfer
    ? { fullName: 'New Athlete', cpf: '12345678901', birthDate: '01/01/1990', phone: '55999999999', email: 'new@example.com', termsAccepted: true }
    : { city: 'Alegrete', phone: '55999999999' };
  const response = await route[transfer ? 'POST' : 'PATCH']({ json: async () => body }, { params: Promise.resolve({ id: participant.id }) });
  return { response, participant, writes };
}

test('alterações abertas até 07/03 (fechamento do último lote), sem depender de variável de ambiente', () => {
  process.env.PORTAL_CHANGES_CLOSE_AT = '2020-01-01T00:00:00-03:00';
  try {
    assert.equal(portalAuthAt('2026-12-02T12:00:00-03:00').PORTAL_CHANGES_LOCKED, false);
    assert.equal(portalAuthAt('2026-12-02T12:00:00-03:00').changesAreOpen(), true);
    assert.equal(portalAuthAt(BEFORE).changesAreOpen(), true);
    assert.equal(portalAuthAt(AFTER).changesAreOpen(), false);
  } finally {
    delete process.env.PORTAL_CHANGES_CLOSE_AT;
  }
});

for (const transfer of [false, true]) {
  const kind = transfer ? 'transferência' : 'alteração';
  test(`${kind} do atleta funciona dentro do prazo`, async () => {
    const result = await run({ transfer });
    assert.equal(result.response.status, 200);
    assert.ok(result.writes.length > 0);
  });
  test(`${kind} do atleta é recusada depois de 07/03, sem gravar nada`, async () => {
    const result = await run({ transfer, now: AFTER });
    assert.equal(result.response.status, 403);
    assert.match(result.response.body.error, /07\/03/);
    assert.equal(result.writes.length, 0);
    assert.equal(result.participant.fullName, 'Old Athlete');
  });
  test(`${kind} pela organização funciona mesmo depois do prazo`, async () => {
    const result = await run({ transfer, role: 'ADMIN', now: AFTER });
    assert.equal(result.response.status, 200);
    assert.ok(result.writes.length > 0);
  });
  test(`${kind} de inscrição de edição anterior é recusada para o atleta`, async () => {
    const result = await run({ transfer, lotId: null });
    assert.equal(result.response.status, 403);
    assert.equal(result.writes.length, 0);
  });
}

test('transferência tira a equipe do atleta anterior (a pessoa nova escolhe a dela)', async () => {
  const result = await run({ transfer: true });
  assert.equal(result.participant.teamId, null);
  assert.equal(result.participant.teamJoinedAt, null);
});
