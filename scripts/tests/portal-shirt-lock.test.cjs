/* eslint-disable @typescript-eslint/no-require-imports */
// Tamanho da camiseta pelo portal: só até 14/02 (pedido à fábrica em 15/02), só tamanhos da lista
// e nunca em inscrições sem camiseta (Lote Extra). Transferência nunca muda a camiseta.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createLoader } = require('./_srcLoader.cjs');

async function run(transfer, body, { role = 'PARTICIPANT', now = '2027-01-10T12:00:00-03:00', lotId = 'lote1', tshirtSize = 'Camiseta M' } = {}) {
  const participant = { id: 'athlete', fullName: 'Atleta', birthDate: '01/01/1990', tshirtSize, email: 'athlete@example.com', order: { modalityId: 'competicao', lotId } };
  const writes = [];
  const load = createLoader({
    now,
    mocks: {
      'next/server': { NextResponse: { json: (body, options) => ({ body, status: options?.status ?? 200 }) } },
      '@/lib/portalAuth': { changesAreOpen: () => true, requirePortalUser: async () => ({ id: 'user', email: participant.email, role }), normalizeEmail: (s) => s.trim().toLowerCase(), createPasswordToken: async () => ({}), portalBaseUrl: () => '' },
      '@/lib/email': { sendPortalPasswordSetupEmail: async () => { throw Error('Unexpected email'); } },
      '@/lib/prisma': { prisma: {
        participant: { findFirst: async () => participant, update: async ({ data }) => { writes.push(data); Object.assign(participant, data); return participant; } },
        participantChangeLog: { create: async () => ({}) },
        portalUser: { upsert: async () => ({ requiresPasswordSetup: false, passwordHash: 'existing' }) },
        $transaction: async (ops) => Promise.all(ops),
      } },
    },
  });
  const route = load(`src/app/api/portal/participants/[id]/${transfer ? 'transfer/' : ''}route.ts`);
  const response = await route[transfer ? 'POST' : 'PATCH']({ json: async () => body }, { params: Promise.resolve({ id: participant.id }) });
  return { response, participant, writes };
}

test('atleta troca o tamanho da camiseta antes de 15/02', async () => {
  const result = await run(false, { tshirtSize: 'Baby Look - P' });
  assert.equal(result.response.status, 200);
  assert.equal(result.participant.tshirtSize, 'Baby Look - P');
});

test('tamanho fora da lista é ignorado', async () => {
  const result = await run(false, { tshirtSize: 'Camiseta XGG', city: 'Alegrete' });
  assert.equal(result.response.status, 200);
  assert.equal(result.participant.tshirtSize, 'Camiseta M');
  assert.equal(Object.hasOwn(result.writes[0], 'tshirtSize'), false);
});

for (const role of ['PARTICIPANT', 'ADMIN']) {
  test(`a partir de 15/02 a camiseta não muda pelo portal (${role})`, async () => {
    const result = await run(false, { tshirtSize: 'Camiseta GG', city: 'Alegrete' }, { role, now: '2027-02-15T00:00:00-03:00' });
    assert.equal(result.response.status, 200);
    assert.equal(result.participant.tshirtSize, 'Camiseta M');
    assert.equal(result.participant.city, 'Alegrete');
    assert.equal(Object.hasOwn(result.writes[0], 'tshirtSize'), false);
  });
}

test('inscrição sem camiseta (Lote Extra) não ganha camiseta pelo portal', async () => {
  const result = await run(false, { tshirtSize: 'Camiseta M' }, { lotId: 'loteExtra', tshirtSize: 'Sem camiseta', now: '2027-02-20T12:00:00-03:00' });
  assert.equal(result.response.status, 400);
  assert.equal(result.participant.tshirtSize, 'Sem camiseta');
  assert.equal(result.writes.length, 0);
});

test('nome e nascimento podem ser corrigidos; data inválida é recusada', async () => {
  const ok = await run(false, { fullName: '  Maria   da Silva ', birthDate: '05/06/1992' });
  assert.equal(ok.response.status, 200);
  assert.equal(ok.participant.fullName, 'Maria da Silva');
  assert.equal(ok.participant.birthDate, '05/06/1992');
  const bad = await run(false, { birthDate: '1992-06-05' });
  assert.equal(bad.response.status, 400);
  assert.equal(bad.writes.length, 0);
});

test('CPF, e-mail e modalidade não mudam pelo PATCH', async () => {
  const result = await run(false, { cpf: '00000000000', email: 'x@y.com', modalityId: 'kids', city: 'Uruguaiana' });
  assert.equal(result.response.status, 200);
  assert.deepEqual(Object.keys(result.writes[0]), ['city']);
});

for (const tshirtSize of [undefined, 'Camiseta GG']) {
  test(`transferência mantém a camiseta original (pedido: ${tshirtSize})`, async () => {
    const result = await run(true, { fullName: 'New Athlete', cpf: '12345678901', birthDate: '01/01/1990', phone: '55999999999', email: 'new@example.com', termsAccepted: true, tshirtSize });
    assert.equal(result.response.status, 200);
    assert.equal(result.participant.fullName, 'New Athlete');
    assert.equal(result.participant.tshirtSize, 'Camiseta M');
    assert.equal(Object.hasOwn(result.writes[0], 'tshirtSize'), false);
  });
}
