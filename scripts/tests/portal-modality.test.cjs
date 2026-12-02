/* eslint-disable @typescript-eslint/no-require-imports */
// Troca de modalidade pelo Portal do Atleta: só Solo <-> Diversão, mesmo preço, pedido de 1 atleta.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createLoader } = require('./_srcLoader.cjs');

const NOW = '2027-01-10T12:00:00-03:00';
const rules = createLoader({ now: NOW })('src/lib/registrationChanges.ts');
const plain = (value) => JSON.parse(JSON.stringify(value));

test('prazos saem do calendário de lotes', () => {
  assert.equal(rules.PORTAL_EDITS.closesLabel, '07/03');
  assert.equal(rules.PORTAL_EDITS.closesAt, '2027-03-08T00:00:00-03:00');
  assert.equal(rules.PORTAL_EDITS.shirtClosesLabel, '14/02');
  assert.equal(rules.PORTAL_EDITS.shirtClosesAt, '2027-02-15T00:00:00-03:00');
});

test('idade no dia da prova (14/03/2027)', () => {
  assert.equal(rules.ageOnRaceDay('14/03/2011'), 16);
  assert.equal(rules.ageOnRaceDay('15/03/2011'), 15);
  assert.equal(rules.ageOnRaceDay('2011-03-14'), null);
  assert.equal(rules.isValidBirthDate('31/13/1990'), false);
});

test('Solo vai para Diversão e Diversão vai para Solo', () => {
  const solo = rules.modalityChangeOptions({ modalityId: 'competicao', lotId: 'blackWeek', participantsInOrder: 1, birthDate: '01/01/1990' });
  assert.deepEqual(plain(solo), { allowed: true, options: [{ id: 'diversao', name: 'Diversão' }] });
  const fun = rules.modalityChangeOptions({ modalityId: 'diversao', lotId: 'lote1', participantsInOrder: 1, birthDate: '01/01/1990' });
  assert.deepEqual(plain(fun), { allowed: true, options: [{ id: 'competicao', name: 'Solo' }] });
});

test('menor de 16 na Diversão não pode ir para o Solo', () => {
  const result = rules.modalityChangeOptions({ modalityId: 'diversao', lotId: 'lote1', participantsInOrder: 1, birthDate: '01/01/2015' });
  assert.equal(result.allowed, true);
  assert.match(result.options[0].blockedReason, /16 anos/);
});

test('Duplas, Quartetos, Kids, pedido com 2 atletas e edição anterior ficam com a organização', () => {
  for (const modalityId of ['duplas', 'equipes', 'kids']) {
    assert.equal(rules.modalityChangeOptions({ modalityId, lotId: 'lote1', participantsInOrder: 1, birthDate: '01/01/1990' }).allowed, false, modalityId);
  }
  assert.equal(rules.modalityChangeOptions({ modalityId: 'competicao', lotId: 'lote1', participantsInOrder: 2, birthDate: '01/01/1990' }).allowed, false);
  assert.equal(rules.modalityChangeOptions({ modalityId: 'competicao', lotId: null, participantsInOrder: 1, birthDate: '01/01/1990' }).allowed, false);
});

test('histórico fica legível', () => {
  assert.deepEqual(plain(rules.describeChange({ action: 'MODALITY_CHANGE', beforeJson: { modalityId: 'competicao' }, afterJson: { modalityId: 'diversao' } })), { title: 'Modalidade alterada', detail: 'Solo → Diversão' });
  assert.deepEqual(plain(rules.describeChange({ action: 'PARTICIPANT_UPDATE', beforeJson: { city: 'A', tshirtSize: 'Camiseta M' }, afterJson: { city: 'B', tshirtSize: 'Camiseta G' } })), { title: 'Dados atualizados', detail: 'cidade, camiseta Camiseta M → Camiseta G' });
});

async function change(body, { order = {}, participant = {}, role = 'PARTICIPANT', now = NOW, open = true, staleOrder = false } = {}) {
  const state = {
    order: { id: 'order1', modalityId: 'competicao', lotId: 'blackWeek', totalAmount: 12800, _count: { participants: 1 }, ...order },
    logs: [],
  };
  const record = { id: 'athlete', birthDate: '01/01/1990', ...participant, order: state.order };
  const tx = {
    order: { updateMany: async ({ where, data }) => {
      if (staleOrder || where.id !== state.order.id || where.modalityId !== state.order.modalityId) return { count: 0 };
      Object.assign(state.order, data);
      return { count: 1 };
    } },
    participantChangeLog: { create: async ({ data }) => { state.logs.push(data); return data; } },
  };
  const load = createLoader({
    now,
    mocks: {
      'next/server': { NextResponse: { json: (body, options) => ({ body, status: options?.status ?? 200 }) } },
      '@/lib/portalAuth': { changesAreOpen: () => open, requirePortalUser: async () => ({ id: 'user', email: 'a@b.com', role }), normalizeEmail: (s) => s },
      '@/lib/prisma': { prisma: { participant: { findFirst: async () => record }, $transaction: async (fn) => fn(tx) } },
    },
  });
  const route = load('src/app/api/portal/participants/[id]/modality/route.ts');
  const response = await route.POST({ json: async () => body }, { params: Promise.resolve({ id: 'athlete' }) });
  return { response, state };
}

test('troca Solo -> Diversão muda só a modalidade do pedido e registra no histórico', async () => {
  const { response, state } = await change({ modalityId: 'diversao' });
  assert.equal(response.status, 200);
  assert.equal(response.body.modality.name, 'Diversão');
  assert.equal(state.order.modalityId, 'diversao');
  assert.equal(state.order.totalAmount, 12800);
  assert.equal(state.order.lotId, 'blackWeek');
  assert.equal(state.logs.length, 1);
  assert.equal(state.logs[0].action, 'MODALITY_CHANGE');
  assert.deepEqual(plain(state.logs[0].beforeJson), { modalityId: 'competicao' });
  assert.equal(state.logs[0].afterJson.modalityId, 'diversao');
});

test('modalidade fora das opções é recusada sem gravar', async () => {
  for (const modalityId of ['kids', 'duplas', 'equipes', 'competicao', 'xpto', undefined]) {
    const { response, state } = await change({ modalityId });
    assert.equal(response.status, 400, String(modalityId));
    assert.equal(state.order.modalityId, 'competicao');
    assert.equal(state.logs.length, 0);
  }
});

test('dupla não troca pelo portal', async () => {
  const { response, state } = await change({ modalityId: 'diversao' }, { order: { modalityId: 'duplas', _count: { participants: 2 } } });
  assert.equal(response.status, 400);
  assert.equal(state.order.modalityId, 'duplas');
});

test('menor de 16 não vai para o Solo', async () => {
  const { response, state } = await change({ modalityId: 'competicao' }, { order: { modalityId: 'diversao' }, participant: { birthDate: '20/05/2012' } });
  assert.equal(response.status, 400);
  assert.match(response.body.error, /16 anos/);
  assert.equal(state.order.modalityId, 'diversao');
});

test('depois do prazo o atleta não troca; a organização troca', async () => {
  const athlete = await change({ modalityId: 'diversao' }, { open: false });
  assert.equal(athlete.response.status, 403);
  assert.equal(athlete.state.order.modalityId, 'competicao');
  const admin = await change({ modalityId: 'diversao' }, { open: false, role: 'ADMIN' });
  assert.equal(admin.response.status, 200);
  assert.equal(admin.state.order.modalityId, 'diversao');
});

test('se a modalidade mudou no meio do caminho, não grava nada', async () => {
  const { response, state } = await change({ modalityId: 'diversao' }, { staleOrder: true });
  assert.equal(response.status, 409);
  assert.equal(state.logs.length, 0);
});
