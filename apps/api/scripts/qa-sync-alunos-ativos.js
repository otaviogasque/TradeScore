/**
 * Testa de ponta a ponta, no schema isolado `qa_teste`, as mudanças de
 * 13/11/2026 no financial-sync:
 *
 *   - alunos ATIVOS fora de `inadimplentes` entram pela sync (ligados pelo nome);
 *   - status "em dia" (dívida aberta sem nada vencido), no JS e no SQL;
 *   - upgrade/downsell: parcela a vencer com valor novo é atualizada, a que saiu
 *     da origem é cancelada, a trava de 10% segura origem incompleta;
 *   - aluno carregado só pelo nome que entra em `inadimplentes` com e-mail ganha
 *     o contato, sem duplicar;
 *   - rodar de novo não cria nada (idempotência).
 *
 * Usa o RunFinancialSyncUseCase e os repositórios REAIS; só a origem
 * (BigQuery) é simulada, por um adapter em memória controlado por rodada.
 *
 * Não limpa o schema: cria e apaga apenas os próprios registros (clientes
 * "QA Alunos ...", ids de origem "qaal-..."), para não atrapalhar quem mais
 * estiver usando o qa_teste.
 *
 *   npx nest build && node ./scripts/qa-sync-alunos-ativos.js
 */
require('dotenv/config');
const { PrismaClient } = require('@prisma/client');

const SCHEMA = 'qa_teste';
const url = new URL(process.env.DIRECT_URL_SANDBOX);
url.searchParams.set('schema', SCHEMA);
if (url.searchParams.get('schema') === 'public') throw new Error('nunca rodar em public');
// SQL cru (tabela()) lê o schema desta variável — ver schema-qualificado.ts.
process.env.DATABASE_URL_SANDBOX = url.toString();
const p = new PrismaClient({ datasources: { db: { url: url.toString() } } });

const D = '../dist/src/modules/';
const { SyncRunsRepository } = require(D + 'financial-sync/infra/sync-runs.repository');
const { SyncSourceRecordsRepository } = require(D + 'financial-sync/infra/sync-source-records.repository');
const { SyncLockRepository } = require(D + 'financial-sync/infra/sync-lock.repository');
const { CustomersRepository } = require(D + 'customers/infra/customers.repository');
const { FinancialTitlesRepository } = require(D + 'financial-titles/infra/financial-titles.repository');
const { RunFinancialSyncUseCase } = require(D + 'financial-sync/application/run-financial-sync.use-case');
const { toCustomerResponse } = require(D + 'customers/domain/customer.entity');
const { deriveCustomerSummary } = require(D + 'customers/domain/customer-summary');
const { NO_LATE_FEE_CONFIG } = require(D + 'customers/domain/late-fee-config');

const PREFIXO = 'QA Alunos';
const casos = [];
const confere = (rodada, oque, esperado, obtido) => {
  const ok = JSON.stringify(esperado) === JSON.stringify(obtido);
  casos.push({ rodada, oque, esperado: JSON.stringify(esperado), obtido: JSON.stringify(obtido), ok: ok ? 'OK' : 'FALHOU' });
};

// ---------- origem simulada ----------
function linha(o) {
  return {
    id: '', realId: null, dueDate: '2026-12-10', daysOverdue: 0, customerName: '', description: 'QA desc',
    paymentMethod: 'BOLETO BANCÁRIO', costCenter: 'QA Curso', unit: 'Aldeia', installmentNumber: '1',
    totalInstallments: '12', amount: 300, amountCents: 30000, isWrittenOff: null, profile: 'beto',
    email: null, phone: null, loadedAt: null, ...o,
  };
}
const mes = (n) => `2027-${String(n).padStart(2, '0')}-10`;

// Aluna em dia, nova: plano de 12 parcelas no centro de custo "QA Aldeia" e
// uma segunda dívida em "QA Outro" (precisa cair no MESMO cadastro).
const emDiaPlano = () =>
  Array.from({ length: 12 }, (_, i) =>
    linha({ id: `qaal-e${i + 1}`, customerName: `${PREFIXO} Em Dia - renegociação`, costCenter: 'QA Aldeia',
      installmentNumber: String(i + 1), dueDate: mes(i + 1) }),
  );
const emDiaOutra = linha({ id: 'qaal-o1', customerName: `${PREFIXO} Em Dia`, costCenter: 'QA Outro', totalInstallments: '1', amount: 99, amountCents: 9900 });
// Cliente já cadastrado sem contato e homônimos.
const semContato = linha({ id: 'qaal-s1', customerName: `${PREFIXO} Sem Contato`, totalInstallments: '1' });
const homonimo = linha({ id: 'qaal-h1', customerName: `${PREFIXO} Homonimo`, totalInstallments: '1' });
// Devedora clássica (em inadimplentes, com e-mail) + uma futura da mesma dívida.
const devVencida = linha({ id: 'qaal-d1', customerName: `${PREFIXO} Devedora`, email: 'devedora@qa.local', daysOverdue: 40,
  dueDate: '2026-10-01', costCenter: 'QA Dev', totalInstallments: '2', loadedAt: '2026-11-13T06:00:00Z', isWrittenOff: 0 });
const devFutura = linha({ id: 'qaal-d2', customerName: `${PREFIXO} Devedora`, costCenter: 'QA Dev', totalInstallments: '2', installmentNumber: '2' });

const origem = { vencidas: [], futurasDevedores: [], todasFuturas: [], pagas: [] };
const adapter = {
  fetchAll: async () => origem.vencidas,
  fetchUpcomingForDebtors: async () => ({ upcoming: origem.futurasDevedores, paidHistory: [] }),
  fetchPaidAtSource: async () => origem.pagas,
  fetchAllUpcoming: async () => origem.todasFuturas,
  fetchOpenAtSource: async () =>
    [...origem.vencidas, ...origem.todasFuturas].map((r) => ({ externalId: r.id, amount: r.amount, dueDate: r.dueDate })),
};

const runsDoTeste = [];
const executar = async () => {
  const r = await useCase().execute('DAILY_INCREMENTAL');
  runsDoTeste.push(r.id);
  return r;
};
const useCase = () =>
  new RunFinancialSyncUseCase(
    adapter, new SyncRunsRepository(p), new SyncSourceRecordsRepository(p), new CustomersRepository(p),
    new FinancialTitlesRepository(p), new SyncLockRepository(p),
  );

// ---------- leitura do estado ----------
async function aluno(nomeExato) {
  const lista = await p.customer.findMany({
    where: { name: nomeExato, deletedAt: null },
    include: { financialTitles: { where: { deletedAt: null }, include: { installments: { where: { deletedAt: null } } } } },
  });
  return lista;
}
async function statusSql(ids) {
  const repo = new CustomersRepository(p);
  const linhas = await repo.findStatsAggregated(NO_LATE_FEE_CONFIG, new Date());
  const st = (r) => (r.temNegociacao ? 'em_negociacao' : r.temAtivo ? (r.temVencido ? 'ativo' : 'em_dia') : r.temTitulo ? 'quitado' : 'inativo');
  return Object.fromEntries(linhas.filter((r) => ids.includes(r.id)).map((r) => [r.id, st(r)]));
}
const parcela = async (externalId) => {
  const rec = await p.syncSourceRecord.findFirst({ where: { externalId, action: 'CREATED' }, include: { installment: true } });
  return rec?.installment ? { status: rec.installment.status, amount: Number(rec.installment.amount) } : null;
};

// ---------- limpeza só do que é deste teste ----------
async function limpar() {
  const clientes = await p.customer.findMany({ where: { name: { startsWith: PREFIXO } }, select: { id: true } });
  const ids = clientes.map((c) => c.id);
  const titulos = (await p.financialTitle.findMany({ where: { customerId: { in: ids } }, select: { id: true } })).map((t) => t.id);
  await p.syncSourceRecord.deleteMany({ where: { OR: [{ externalId: { startsWith: 'qaal-' } }, { financialTitleId: { in: titulos } }] } });
  await p.installment.deleteMany({ where: { financialTitleId: { in: titulos } } });
  await p.financialTitle.deleteMany({ where: { id: { in: titulos } } });
  await p.customer.deleteMany({ where: { id: { in: ids } } });
  await p.syncSourceRecord.deleteMany({ where: { syncRunId: { in: runsDoTeste } } });
  const runs = await p.syncRun.deleteMany({ where: { id: { in: runsDoTeste } } });
  return { clientes: ids.length, titulos: titulos.length, runs: runs.count };
}

(async () => {
  console.log('limpeza inicial:', await limpar());
  const antes = await p.customer.count();

  // Cadastros que já existem antes da sync.
  await p.customer.create({ data: { name: `${PREFIXO} Sem Contato` } });
  await p.customer.create({ data: { name: `${PREFIXO} Homonimo`, email: 'h1@qa.local' } });
  await p.customer.create({ data: { name: `${PREFIXO} Homonimo` } });

  // ===== Rodada 1: carga inicial
  origem.vencidas = [devVencida];
  origem.futurasDevedores = [devFutura];
  origem.todasFuturas = [devFutura, ...emDiaPlano(), emDiaOutra, semContato, homonimo];
  const r1 = await executar();
  confere(1, 'run concluída', 'concluido', r1.status);

  const emDia1 = await aluno(`${PREFIXO} Em Dia`);
  confere(1, 'aluna nova: 1 cadastro, nome limpo, sem contato', [1, null], [emDia1.length, emDia1[0]?.email ?? null]);
  confere(1, 'aluna nova: 2 títulos (2 dívidas)', 2, emDia1[0]?.financialTitles.length);
  confere(1, 'aluna nova: 13 parcelas PENDING', 13, emDia1[0]?.financialTitles.flatMap((t) => t.installments).filter((i) => i.status === 'PENDING').length);
  const sc1 = await aluno(`${PREFIXO} Sem Contato`);
  confere(1, 'cadastro sem contato existente recebe a dívida (sem duplicar)', [1, 1], [sc1.length, sc1[0]?.financialTitles.length]);
  const hom1 = await aluno(`${PREFIXO} Homonimo`);
  confere(1, 'homônimos: nenhum título', 0, hom1.reduce((n, c) => n + c.financialTitles.length, 0));
  const dev1 = await aluno(`${PREFIXO} Devedora`);
  confere(1, 'devedora: 1 cadastro com e-mail, 2 parcelas no mesmo título', [1, 'devedora@qa.local', 1, 2],
    [dev1.length, dev1[0]?.email, dev1[0]?.financialTitles.length, dev1[0]?.financialTitles[0]?.installments.length]);

  const jsStatus = (c) => toCustomerResponse(c).status;
  confere(1, 'status JS: em dia / em dia / inadimplente', ['em_dia', 'em_dia', 'ativo'], [jsStatus(emDia1[0]), jsStatus(sc1[0]), jsStatus(dev1[0])]);
  const sql1 = await statusSql([emDia1[0].id, sc1[0].id, dev1[0].id]);
  confere(1, 'status SQL (dashboard) igual ao JS', ['em_dia', 'em_dia', 'ativo'], [sql1[emDia1[0].id], sql1[sc1[0].id], sql1[dev1[0].id]]);

  const lista = await new CustomersRepository(p).findAllUnpaginated(PREFIXO);
  const resp = lista.map((c) => toCustomerResponse(c));
  confere(1, 'listagem enxuta: sem títulos na resposta e status certo',
    { semTitulos: true, emDia: 'em_dia' },
    { semTitulos: resp.every((c) => !('financialTitles' in c)), emDia: resp.find((c) => c.name === `${PREFIXO} Em Dia`)?.status });
  confere(1, 'listagem enxuta = cálculo completo (valor e status)', true,
    lista.every((c) => {
      const completo = [emDia1, sc1, dev1, hom1].flat().find((x) => x.id === c.id);
      if (!completo) return true;
      const a = deriveCustomerSummary(completo.financialTitles);
      const b = toCustomerResponse(c);
      return a.status === b.status && Math.abs(a.openAmount - b.openAmount) < 0.01;
    }));

  // ===== Rodada 2: idempotência
  const r2 = await executar();
  confere(2, 'mesma origem de novo: nada criado', 0, r2.createdCount);
  confere(2, 'nenhum cadastro novo', 1, (await aluno(`${PREFIXO} Em Dia`)).length);

  // ===== Rodada 3: upgrade — e1 sobe de valor, e2 some, e13 entra no plano
  const plano = emDiaPlano();
  plano[0] = { ...plano[0], amount: 450, amountCents: 45000 };
  plano.splice(1, 1);
  plano.push(linha({ id: 'qaal-e13', customerName: `${PREFIXO} Em Dia`, costCenter: 'QA Aldeia', installmentNumber: '13', dueDate: '2028-01-10', amount: 450, amountCents: 45000 }));
  origem.todasFuturas = [devFutura, ...plano, emDiaOutra, semContato, homonimo];
  const r3 = await executar();
  confere(3, 'upgrade: só a parcela nova é criada', 1, r3.createdCount);
  confere(3, 'e1 com valor novo', { status: 'PENDING', amount: 450 }, await parcela('qaal-e1'));
  confere(3, 'e2 (saiu da origem) cancelada', { status: 'CANCELLED', amount: 300 }, await parcela('qaal-e2'));
  confere(3, 'e13 (plano novo) criada', { status: 'PENDING', amount: 450 }, await parcela('qaal-e13'));
  const emDia3 = (await aluno(`${PREFIXO} Em Dia`))[0];
  const tituloAldeia = emDia3.financialTitles.find((t) => t.costCenter === 'QA Aldeia');
  // 450 (e1) + 10 x 300 (e3..e12) + 450 (e13) = 3900
  confere(3, 'total do título recalculado sem a cancelada', 3900, Number(tituloAldeia.totalAmount));
  confere(3, 'título segue aberto e aluna segue em dia', ['OPEN', 'em_dia'], [tituloAldeia.status, toCustomerResponse(emDia3).status]);

  // ===== Rodada 4: trava — a origem "perde" quase tudo de uma vez
  origem.todasFuturas = [devFutura, plano[0]];
  await executar();
  confere(4, 'origem incompleta: nada cancelado', { status: 'PENDING', amount: 300 }, await parcela('qaal-e3'));
  origem.todasFuturas = [devFutura, ...plano, emDiaOutra, semContato, homonimo];

  // ===== Rodada 5: a aluna em dia atrasa e entra em inadimplentes com e-mail
  origem.vencidas = [devVencida, linha({ id: 'qaal-v1', customerName: `${PREFIXO} Em Dia`, email: 'emdia@qa.local',
    daysOverdue: 5, dueDate: '2026-11-08', costCenter: 'QA Vencida', totalInstallments: '1', loadedAt: '2026-11-13T06:00:00Z', isWrittenOff: 0 })];
  const r5 = await executar();
  const emDia5 = await aluno(`${PREFIXO} Em Dia`);
  confere(5, 'entrou em inadimplentes: 1 parcela nova', 1, r5.createdCount);
  confere(5, 'mesmo cadastro ganha o e-mail (sem duplicar)', [1, 'emdia@qa.local'], [emDia5.length, emDia5[0]?.email]);
  confere(5, 'status vira inadimplente (JS e SQL)', ['ativo', 'ativo'],
    [toCustomerResponse(emDia5[0]).status, (await statusSql([emDia5[0].id]))[emDia5[0].id]]);

  // ===== Rodada 6: idempotência depois de tudo
  const r6 = await executar();
  confere(6, 'nada criado na repetição', 0, r6.createdCount);
  confere(6, 'cadastros "QA Alunos" no fim (em dia, sem contato, 2 homônimos, devedora)', 5,
    await p.customer.count({ where: { name: { startsWith: PREFIXO }, deletedAt: null } }));

  console.table(casos);
  const falhas = casos.filter((c) => c.ok !== 'OK').length;
  console.log('limpeza final:', await limpar());
  confere('fim', 'schema volta ao total de clientes de antes', antes, await p.customer.count());
  console.log(`clientes no qa_teste: antes ${antes}, depois ${await p.customer.count()}`);
  console.log(falhas ? `\n${falhas} FALHA(S)` : `\nTODOS OS ${casos.length} CASOS PASSARAM`);
  process.exitCode = falhas ? 1 : 0;
})()
  .catch(async (e) => {
    console.error('ERRO', e);
    try { console.log('limpeza após erro:', await limpar()); } catch {}
    process.exitCode = 1;
  })
  .finally(() => p.$disconnect());
