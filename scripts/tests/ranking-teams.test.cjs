/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const ts = require('typescript');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');

function load(file, mocks = {}, extra = {}) {
  const code = ts.transpileModule(readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const exports = {};
  vm.runInNewContext(code, { exports, require: (name) => mocks[name] ?? require(name), console: { error() {} }, Date, Map, Set, URL, JSON, ...extra });
  return exports;
}
const plain = (value) => JSON.parse(JSON.stringify(value));

const names = load('src/lib/teamNames.ts');
const cities = load('src/config/cities.ts');
const rankingConfig = load('src/config/ranking.ts');
const rankingMocks = { '@/lib/prisma': { prisma: {} }, '@/config/cities': cities, '@/config/ranking': rankingConfig };
const { buildRanking, countsForRanking } = load('src/lib/ranking.ts', rankingMocks);

test('nomes de equipe parecidos viram a mesma chave', () => {
  assert.equal(names.normalizeTeamName('MP Fit'), 'mpfit');
  assert.equal(names.normalizeTeamName('MPFit'), 'mpfit');
  assert.equal(names.normalizeTeamName('mp-fit'), 'mpfit');
  assert.equal(names.normalizeTeamName('Evolução Gym'), 'evolucaogym');
  assert.equal(names.cleanTeamName('  Bora   Correr  SG '), 'Bora Correr SG');
});

test('Instagram aceita @, link ou nome puro', () => {
  assert.equal(names.normalizeInstagram('@MPFit'), 'mpfit');
  assert.equal(names.normalizeInstagram('https://www.instagram.com/mp.fit_/?hl=pt'), 'mp.fit_');
  assert.equal(names.normalizeInstagram('nome com espaço'), 'nome');
  assert.equal(names.normalizeInstagram('!!!'), '');
});

test('escolha de equipe inválida é ignorada', () => {
  assert.equal(names.parseTeamChoice(null), null);
  assert.equal(names.parseTeamChoice({ teamId: "x'; drop" }), null);
  assert.equal(names.parseTeamChoice({ newTeam: { name: 'a' } }), null);
  assert.deepEqual(plain(names.parseTeamChoice({ independent: true })), { independent: true });
  assert.deepEqual(plain(names.parseTeamChoice({ teamId: 'cmwwmjrmt016hto8kamlfc3rz' })), { teamId: 'cmwwmjrmt016hto8kamlfc3rz' });
  assert.deepEqual(plain(names.parseTeamChoice({ newTeam: { name: ' Box  Fronteira ', instagram: '@BoxFronteira' } })), { newTeam: { name: 'Box Fronteira', instagram: 'boxfronteira' } });
});

test('escudo provisório: iniciais e cor fixa', () => {
  assert.equal(names.teamInitials('Evolution Gym'), 'EG');
  assert.equal(names.teamInitials('Bora Correr SG'), 'BC');
  assert.equal(names.teamInitials('Academia da Praça'), 'AP');
  assert.equal(names.teamInitials('CrossFit'), 'CR');
  assert.equal(names.teamColor('MP Fit'), names.teamColor('mpfit'));
});

test('cidade digitada de jeitos diferentes cai na mesma cidade', () => {
  const livramento = ['Santana do Livramento', 'Santana do livramento', "Sant'Ana do Livramento", 'Sant’Ana do Livramento', 'Santana do Livramento RS', 'Livramento'];
  for (const text of livramento) assert.equal(cities.findCity(text)?.id, 'santana-do-livramento', text);
  assert.equal(cities.findCity('Uruguaiana Rs')?.id, 'uruguaiana');
  assert.equal(cities.findCity('SÃo Gabriel')?.id, 'sao-gabriel');
  assert.equal(cities.findCity('Jaguari RS')?.id, 'jaguari');
  assert.equal(cities.findCity('Rosário Do Sul')?.id, 'rosario-do-sul');
  assert.equal(cities.findCity('LS Assessoria'), null);
  assert.equal(cities.findCity(''), null);
});

const paid = { status: 'PAID', asaasPaymentStatus: 'RECEIVED', paidAt: new Date('2026-12-01T12:00:00-03:00'), createdAt: new Date('2026-12-01T12:00:00-03:00') };
const team = (id, name, extra = {}) => ({ id, name, city: null, logoUrl: null, status: 'APPROVED', mergedIntoId: null, isIndependent: false, ...extra });
const athletes = (n, teamId, city = 'Alegrete', order = paid) => Array.from({ length: n }, () => ({ teamId, city, order }));

test('só conta inscrição paga, sem cortesia, até 28/02', () => {
  assert.equal(countsForRanking(paid), true);
  assert.equal(countsForRanking({ ...paid, asaasPaymentStatus: 'EXTERNAL_PAID' }), true);
  assert.equal(countsForRanking({ ...paid, asaasPaymentStatus: null }), true);
  assert.equal(countsForRanking({ ...paid, asaasPaymentStatus: 'COMPLIMENTARY' }), false);
  assert.equal(countsForRanking({ ...paid, status: 'PENDING' }), false);
  assert.equal(countsForRanking({ ...paid, paidAt: new Date('2027-02-28T23:59:00-03:00') }), true);
  assert.equal(countsForRanking({ ...paid, paidAt: new Date('2027-03-01T00:00:00-03:00') }), false);
});

test('tabela: a partir de 4 atletas; no empate fica na frente quem chegou primeiro; pódio só com 3', () => {
  const teams = [team('a', 'Alfa'), team('b', 'Bravo'), team('c', 'Charlie'), team('d', 'Delta'), team('e', 'Eco')];
  const early = { ...paid, paidAt: new Date('2026-12-01T10:00:00-03:00') };
  const late = { ...paid, paidAt: new Date('2026-12-05T10:00:00-03:00') };
  const ranking = buildRanking([
    ...athletes(10, 'a'), ...athletes(5, 'b', 'Alegrete', early), ...athletes(1, 'b', 'Alegrete', late),
    ...athletes(6, 'c', 'Alegrete', early), ...athletes(4, 'd'), ...athletes(3, 'e'),
  ], teams);
  assert.deepEqual(plain(ranking.teams.map((r) => [r.position, r.name, r.athletes, r.podium])), [
    [1, 'Alfa', 10, true], [2, 'Charlie', 6, true], [3, 'Bravo', 6, true], [4, 'Delta', 4, false],
  ]);
  assert.equal('reachedAt' in ranking.teams[0], false);
});

test('Independentes aparecem à parte, fora do pódio', () => {
  const teams = [team('ind', 'Independentes', { isIndependent: true }), team('a', 'Alfa')];
  const ranking = buildRanking([...athletes(30, 'ind'), ...athletes(5, 'a')], teams);
  assert.equal(ranking.teams.length, 1);
  assert.equal(ranking.teams[0].position, 1);
  assert.equal(ranking.teams[0].podium, true);
  assert.equal(ranking.independents.athletes, 30);
});

test('duplicata fundida soma na equipe principal; cortesia e pendente não contam', () => {
  const teams = [team('a', 'MP Fit'), team('dup', 'Mp fit academia', { status: 'MERGED', mergedIntoId: 'a' })];
  const ranking = buildRanking([
    ...athletes(2, 'a'), ...athletes(2, 'dup'),
    ...athletes(5, 'a', 'Alegrete', { ...paid, asaasPaymentStatus: 'COMPLIMENTARY' }),
    ...athletes(5, 'a', 'Alegrete', { ...paid, status: 'PENDING' }),
  ], teams);
  assert.deepEqual(plain(ranking.teams.map((r) => [r.name, r.athletes])), [['MP Fit', 4]]);
});

test('aba Cidades conta a cidade do atleta, mesmo sem equipe', () => {
  const ranking = buildRanking([
    ...athletes(3, null, 'Santana do Livramento'), ...athletes(2, null, "Sant'Ana do Livramento"),
    ...athletes(4, null, 'Uruguaiana RS'), ...athletes(9, null, 'Cidade Desconhecida'), ...athletes(3, null, 'Itaqui'),
  ], []);
  assert.deepEqual(plain(ranking.cities.map((r) => [r.position, r.name, r.athletes])), [[1, 'Santana do Livramento', 5], [2, 'Uruguaiana', 4]]);
  assert.equal(ranking.cities[1].logoUrl, '/brasoes/uruguaiana.png');
});

test('cidade mostra as equipes dela (2+ atletas) e vira a aba principal com poucas equipes', () => {
  const teams = [
    team('a', 'Evolution Gym', { city: 'Santana do Livramento' }), team('b', 'Cross Rosul'), team('c', 'Solo'),
    team('ind', 'Independentes', { isIndependent: true }),
  ];
  const ranking = buildRanking([
    ...athletes(9, 'a', 'Alegrete'), ...athletes(3, 'b', 'Rosário do Sul'), ...athletes(1, 'b', 'Alegrete'),
    ...athletes(1, 'c', 'Alegrete'), ...athletes(6, 'ind', 'Rosário do Sul'),
  ], teams);
  assert.equal(ranking.mainTab, 'cidades');
  const byName = Object.fromEntries(ranking.cities.map((r) => [r.name, r.teams.map((t) => [t.name, t.athletes])]));
  assert.deepEqual(plain(byName['Rosário do Sul']), [['Cross Rosul', 4]]); // maioria dos atletas
  assert.deepEqual(plain(byName['Alegrete']), []); // Evolution Gym tem cidade cadastrada; "Solo" só tem 1
  assert.equal(byName['Santana do Livramento'], undefined); // cidade sem 4 atletas não aparece

  const many = buildRanking(['a', 'b', 'c', 'd', 'e'].flatMap((id) => athletes(4, id)), ['a', 'b', 'c', 'd', 'e'].map((id) => team(id, id)));
  assert.equal(many.mainTab, 'equipes');
});

// --- equipe na inscrição (src/lib/teams.ts) ---
function teamsWithDb(rows) {
  const db = { rows: rows.map((r) => ({ ...r })), created: [] };
  const prisma = {
    team: {
      findUnique: async ({ where }) => db.rows.find((r) => (where.id ? r.id === where.id : where.normalizedName ? r.normalizedName === where.normalizedName : r.couponCode === where.couponCode)) ?? null,
      findFirst: async ({ where }) => db.rows.find((r) => r.isIndependent === where.isIndependent) ?? null,
      create: async ({ data }) => { const row = { id: `new-${db.rows.length}`, status: 'NEW', mergedIntoId: null, ...data }; db.rows.push(row); db.created.push(row); return row; },
    },
  };
  const mod = load('src/lib/teams.ts', { '@/lib/prisma': { prisma }, '@/lib/teamNames': names });
  return { ...mod, db };
}
const ROWS = [
  { id: 'ind', name: 'Independentes', normalizedName: 'independentes', status: 'APPROVED', mergedIntoId: null, isIndependent: true },
  { id: 'mpfit', name: 'MP Fit', normalizedName: 'mpfit', status: 'APPROVED', mergedIntoId: null, isIndependent: false },
  { id: 'dup', name: 'Mp fit academia', normalizedName: 'mpfitacademia', status: 'MERGED', mergedIntoId: 'mpfit', isIndependent: false },
  { id: 'bora', name: 'Bora Correr SG', normalizedName: 'boracorrersg', status: 'APPROVED', mergedIntoId: null, isIndependent: false, couponCode: 'BORACORRERSG' },
];

test('inscrição: equipe existente, fundida, Independente, nova e cupom do grupo', async () => {
  const { resolveParticipantTeams, db } = teamsWithDb(ROWS);
  const ids = await resolveParticipantTeams([
    { teamId: 'cmwwmjrmt016hto8kamlfc3rz' }, // não existe
    { independent: true },
    { newTeam: { name: 'MPFit', instagram: '' } }, // já existe como "MP Fit"
    { newTeam: { name: 'Box Fronteira', instagram: '@boxfronteira' } },
    { newTeam: { name: 'box fronteira', instagram: '' } }, // mesma equipe nova, criada uma vez
    null,
  ], 'BORACORRERSG');
  assert.deepEqual(plain(ids), ['bora', 'ind', 'mpfit', 'new-4', 'new-4', 'bora']);
  assert.equal(db.created.length, 1);
  assert.equal(db.created[0].instagram, 'boxfronteira');
});

test('inscrição: equipe fundida leva para a principal; erro no banco não bloqueia', async () => {
  const { resolveTeamChoice } = teamsWithDb([...ROWS, { id: 'cmwwmjrmt016hto8kamlfc3rz', name: 'x', normalizedName: 'x', status: 'MERGED', mergedIntoId: 'mpfit' }]);
  assert.equal(await resolveTeamChoice({ teamId: 'cmwwmjrmt016hto8kamlfc3rz' }), 'mpfit');
  const broken = load('src/lib/teams.ts', { '@/lib/prisma': { prisma: { team: { findUnique: async () => { throw new Error('db down'); } } } }, '@/lib/teamNames': names });
  assert.deepEqual(plain(await broken.resolveParticipantTeams([{ teamId: 'cmwwmjrmt016hto8kamlfc3rz' }, null], 'X')), [null, null]);
});

// --- Portal do Atleta (src/app/api/portal/participants/[id]/team/route.ts) ---
function portalTeamRoute({ participants = [], open = true, user = { id: 'u1', email: 'maria@example.test', role: 'PARTICIPANT' } } = {}) {
  const calls = { updates: [], logs: [] };
  const prisma = {
    participant: {
      findFirst: async ({ where }) => participants.find((p) => p.id === where.id && (!where.email || p.email === where.email)) ?? null,
      update: (args) => { calls.updates.push(args); return args; },
    },
    participantChangeLog: { create: (args) => { calls.logs.push(args); return args; } },
    team: { findUnique: async () => ({ id: 'mpfit', name: 'MP Fit', logoUrl: null }) },
    $transaction: async (ops) => ops,
  };
  const route = load('src/app/api/portal/participants/[id]/team/route.ts', {
    'next/server': { NextResponse: { json: (body, options) => ({ body, status: options?.status ?? 200 }) } },
    '@/lib/prisma': { prisma },
    '@/lib/portalAuth': { requirePortalUser: async () => user, normalizeEmail: (e) => e.trim().toLowerCase() },
    '@/config/ranking': { RANKING: { closesLabel: '28/02' }, teamChangeIsOpen: () => open },
    '@/lib/teamNames': names,
    '@/lib/teams': { resolveTeamChoice: async () => 'mpfit' },
  });
  return { route, calls };
}
const req = (body) => ({ json: async () => body });
const ctx = (id) => ({ params: Promise.resolve({ id }) });
const ATHLETE = { id: 'p1', fullName: 'Maria Souza', email: 'maria@example.test', teamId: null };

test('portal: atleta logado escolhe a equipe da própria inscrição e a troca fica registrada', async () => {
  const { route, calls } = portalTeamRoute({ participants: [ATHLETE] });
  const res = await route.PUT(req({ team: { teamId: 'cmwwmjrmt016hto8kamlfc3rz' } }), ctx('p1'));
  assert.equal(res.status, 200);
  assert.deepEqual(plain(res.body), { team: { id: 'mpfit', name: 'MP Fit', logoUrl: null } });
  assert.equal(calls.updates[0].where.id, 'p1');
  assert.equal(calls.updates[0].data.teamId, 'mpfit');
  assert.equal(calls.logs[0].data.action, 'TEAM_CHANGE');
  assert.equal(calls.logs[0].data.actorUserId, 'u1');
});

test('portal: mesma equipe não gera troca no histórico', async () => {
  const { route, calls } = portalTeamRoute({ participants: [{ ...ATHLETE, teamId: 'mpfit' }] });
  const res = await route.PUT(req({ team: { independent: true } }), ctx('p1'));
  assert.equal(res.status, 200);
  assert.equal(calls.updates.length, 0);
  assert.equal(calls.logs.length, 0);
});

test('portal: inscrição de outro e-mail, escolha vazia e prazo encerrado', async () => {
  const other = await portalTeamRoute({ participants: [ATHLETE], user: { id: 'u2', email: 'joao@example.test', role: 'PARTICIPANT' } })
    .route.PUT(req({ team: { independent: true } }), ctx('p1'));
  assert.equal(other.status, 404);
  const empty = await portalTeamRoute({ participants: [ATHLETE] }).route.PUT(req({ team: {} }), ctx('p1'));
  assert.equal(empty.status, 400);
  const closed = await portalTeamRoute({ participants: [ATHLETE], open: false }).route.PUT(req({ team: { independent: true } }), ctx('p1'));
  assert.equal(closed.status, 403);
});

test('portal: admin ainda troca a equipe depois do prazo', async () => {
  const admin = { id: 'a1', email: 'org@example.test', role: 'ADMIN' };
  const res = await portalTeamRoute({ participants: [ATHLETE], open: false, user: admin })
    .route.PUT(req({ team: { independent: true } }), ctx('p1'));
  assert.equal(res.status, 200);
});

// --- painel /admin/equipes (src/lib/teamAdmin.ts e src/app/api/admin/teams/route.ts) ---
function adminWithDb(rows) {
  const db = { teams: rows.map((r) => ({ logoUrl: null, instagram: null, city: null, couponCode: null, isIndependent: false, mergedIntoId: null, ...r })), moved: [], updates: [] };
  const prisma = {
    team: {
      findUnique: async ({ where }) => db.teams.find((t) => (where.id ? t.id === where.id : t.normalizedName === where.normalizedName)) ?? null,
      create: async ({ data }) => { db.teams.push({ id: `t${db.teams.length}`, ...data }); return data; },
      updateMany: async ({ where, data }) => {
        const hits = db.teams.filter((t) => t.id === where.id && (!where.status || (where.status.not ? t.status !== where.status.not : t.status === where.status)) && (where.isIndependent === undefined || t.isIndependent === where.isIndependent));
        hits.forEach((t) => Object.assign(t, data));
        return { count: hits.length };
      },
      update: ({ where, data }) => ({ op: 'team.update', where, data }),
    },
    participant: { updateMany: (args) => ({ op: 'participant.updateMany', ...args }) },
    $transaction: async (ops) => { db.updates.push(...ops); return ops; },
  };
  return { ...load('src/lib/teamAdmin.ts', { '@/lib/prisma': { prisma }, '@/lib/teamNames': names }), db };
}
const ADMIN_ROWS = [
  { id: 'main', name: 'MP Fit', normalizedName: 'mpfit', status: 'APPROVED' },
  { id: 'dup', name: 'Mp fit academia', normalizedName: 'mpfitacademia', status: 'NEW', instagram: 'mpfit', logoUrl: 'data:image/png;base64,AAAA' },
  { id: 'ind', name: 'Independentes', normalizedName: 'independentes', status: 'APPROVED', isIndependent: true },
];

test('admin: juntar duplicata passa os atletas para a principal e herda logo e Instagram', async () => {
  const { mergeTeams, db } = adminWithDb(ADMIN_ROWS);
  assert.deepEqual(plain(await mergeTeams('dup', 'main')), { ok: true });
  const [moveAthletes, markSource, updateTarget] = db.updates;
  assert.deepEqual(plain(moveAthletes), { op: 'participant.updateMany', where: { teamId: 'dup' }, data: { teamId: 'main' } });
  assert.equal(markSource.data.status, 'MERGED');
  assert.equal(markSource.data.mergedIntoId, 'main');
  assert.equal(updateTarget.data.logoUrl, 'data:image/png;base64,AAAA');
  assert.equal(updateTarget.data.instagram, 'mpfit');
  assert.equal(updateTarget.data.status, 'APPROVED');
});

test('admin: não junta com ela mesma nem os Independentes', async () => {
  const { mergeTeams, db } = adminWithDb(ADMIN_ROWS);
  assert.ok('error' in await mergeTeams('main', 'main'));
  assert.ok('error' in await mergeTeams('ind', 'main'));
  assert.ok('error' in await mergeTeams('main', 'nao-existe'));
  assert.equal(db.updates.length, 0);
});

test('admin: renomear para nome de outra equipe pede para juntar; aprovar e logo', async () => {
  const { updateTeam, approveTeam, setTeamLogo, createTeam, db } = adminWithDb(ADMIN_ROWS);
  const clash = await updateTeam('dup', { name: 'MPFIT' });
  assert.match(clash.error, /Juntar/);
  assert.deepEqual(plain(await updateTeam('dup', { name: 'MP Fit Alegrete', city: ' Alegrete ', instagram: '@MPFitAlegrete' })), { ok: true });
  assert.equal(db.teams[1].normalizedName, 'mpfitalegrete');
  assert.equal(db.teams[1].city, 'Alegrete');
  assert.equal(db.teams[1].instagram, 'mpfitalegrete');
  assert.deepEqual(plain(await approveTeam('dup')), { ok: true });
  assert.equal(db.teams[1].status, 'APPROVED');
  assert.ok('error' in await setTeamLogo('main', 'https://site-externo.com/logo.png'));
  assert.ok('error' in await setTeamLogo('main', 'data:image/svg+xml;base64,PHN2Zz4='));
  assert.ok('error' in await setTeamLogo('main', `data:image/png;base64,${'A'.repeat(200001)}`));
  assert.deepEqual(plain(await setTeamLogo('main', 'data:image/webp;base64,UklGRg==')), { ok: true });
  assert.deepEqual(plain(await setTeamLogo('main', null)), { ok: true });
  assert.ok('error' in await setTeamLogo('ind', 'data:image/png;base64,AAAA'));
  assert.ok('error' in await createTeam({ name: 'mp fit' }));
  assert.deepEqual(plain(await createTeam({ name: 'Box Fronteira', city: 'Uruguaiana' })), { ok: true });
});

test('admin: API recusa quem não é administrador', async () => {
  const calls = [];
  const route = (role) => load('src/app/api/admin/teams/route.ts', {
    'next/server': { NextResponse: { json: (body, options) => ({ body, status: options?.status ?? 200 }) } },
    'next/cache': { revalidatePath: (path) => calls.push(path) },
    '@/lib/portalAuth': { getCurrentPortalUser: async () => (role ? { role } : null) },
    '@/lib/teamAdmin': { approveTeam: async () => ({ ok: true }), createTeam: async () => ({ ok: true }), mergeTeams: async () => ({ ok: true }), setTeamLogo: async () => ({ ok: true }), updateTeam: async () => ({ ok: true }) },
  });
  const body = { json: async () => ({ action: 'approve', id: 'x' }) };
  assert.equal((await route(null).POST(body)).status, 403);
  assert.equal((await route('PARTICIPANT').POST(body)).status, 403);
  assert.equal((await route('ADMIN').POST(body)).status, 200);
  assert.deepEqual(calls, ['/ranking']);
  assert.equal((await route('ADMIN').POST({ json: async () => ({ action: 'apagar', id: 'x' }) })).status, 400);
});
