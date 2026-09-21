/**
 * Testa o financial-sync de ponta a ponta no schema isolado (qa_teste).
 *
 * As duas correcoes de 21/09/2026 no sync nunca foram medidas do zero: elas
 * foram deduzidas da base real, que ja estava suja com 21 mil parcelas
 * duplicadas por uma carga abortada. Aqui o schema comeca vazio, entao o que a
 * segunda rodada criar e duplicata por definicao.
 *
 * O que cada rodada mede:
 *
 *   rodada 1  carga inicial num schema limpo
 *   rodada 2  MESMO csv de novo            -> nao pode criar nada
 *   rodada 3  csv com real_id trocado      -> nao pode criar nada
 *             (era o bug da chave instavel: o sync usava real_id, que muda na
 *              origem entre exports, e toda linha voltava a parecer nova)
 *   rodada 4  csv com 1 linha realmente nova -> tem que criar exatamente 1
 *
 * O csv inclui de proposito o caso patologico que colapsava parcelas: cinco
 * linhas do mesmo cliente com parcela=0 e o MESMO vencimento. Elas tem a mesma
 * chave de correlacao, e o `new Map(...)` anterior guardava so a ultima — as
 * outras quatro ficavam sem registro no ledger e voltavam como novas na
 * sincronizacao seguinte.
 *
 *   node ./scripts/semear-schema-qa.js     (opcional, limpa o schema)
 *   node ./scripts/qa-sync-idempotencia.js
 *
 * Nao precisa da API no ar: chama o use case direto, como o cron faz.
 */
require('dotenv/config');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { PrismaClient } = require('@prisma/client');

const { CsvInadimplentesAdapter } = require('../dist/src/modules/financial-sync/infra/csv-inadimplentes.adapter');
const { SyncRunsRepository } = require('../dist/src/modules/financial-sync/infra/sync-runs.repository');
const { SyncSourceRecordsRepository } = require('../dist/src/modules/financial-sync/infra/sync-source-records.repository');
const { SyncLockRepository } = require('../dist/src/modules/financial-sync/infra/sync-lock.repository');
const { CustomersRepository } = require('../dist/src/modules/customers/infra/customers.repository');
const { FinancialTitlesRepository } = require('../dist/src/modules/financial-titles/infra/financial-titles.repository');
const { RunFinancialSyncUseCase } = require('../dist/src/modules/financial-sync/application/run-financial-sync.use-case');

const SCHEMA = 'qa_teste';
const url = new URL(process.env.DIRECT_URL_SANDBOX);
url.searchParams.set('schema', SCHEMA);
const p = new PrismaClient({ datasources: { db: { url: url.toString() } } });

const casos = [];
const reg = (id, oque, esperado, obtido, ok, detalhe) =>
  casos.push({ id, oque, esperado, obtido, ok, detalhe: detalhe ?? '' });

const COLUNAS = [
  'id', 'real_id', 'data_vencimento', 'dias_atraso', 'cliente', 'descricao',
  'forma_recebimento', 'centro_custo', 'unidade', 'parcela', 'parcelas_total',
  'valor', 'valor_cents', 'eh_distrato', 'profile', 'email', 'telefone',
  '_carregado_em',
];

/** Uma linha do export, com os defaults que o BigQuery projeta. */
function linha(over) {
  return {
    id: '',
    real_id: '',
    data_vencimento: '2026-03-10',
    dias_atraso: '195',
    cliente: 'Cliente QA',
    descricao: 'Mensalidade QA',
    forma_recebimento: 'Boleto',
    centro_custo: 'Educação',
    unidade: 'São Paulo',
    parcela: '1',
    parcelas_total: '1',
    valor: '100.00',
    valor_cents: '10000',
    eh_distrato: '0',
    profile: 'QA',
    email: '',
    telefone: '',
    _carregado_em: '2026-09-21 10:00:00',
    ...over,
  };
}

function escreveCsv(linhas, nome) {
  const campo = (v) => {
    const s = String(v ?? '');
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const corpo = [COLUNAS.join(',')]
    .concat(linhas.map((l) => COLUNAS.map((c) => campo(l[c])).join(',')))
    .join('\n');
  const destino = path.join(os.tmpdir(), nome);
  // utf8 sem BOM: o adapter tem reparo de mojibake condicional, e um arquivo
  // ja legivel tem que passar intacto por ele. Se a acentuacao chegar quebrada
  // no banco, o caso A-05 acusa.
  fs.writeFileSync(destino, corpo, 'utf8');
  return destino;
}

/**
 * As 5 linhas com parcela=0 e mesmo vencimento — o caso que colapsava. Sao do
 * mesmo cliente e do mesmo titulo, e cada uma tem valor diferente para dar pra
 * conferir no banco que as cinco entraram, nao so a ultima.
 */
const COLAPSO = [1, 2, 3, 4, 5].map((n) =>
  linha({
    id: String(20317 + n),
    real_id: String(90000 + n),
    cliente: 'Ronaldo Acentuação Júnior',
    descricao: 'Parcela sem número QA',
    data_vencimento: '2026-04-15',
    parcela: '0',
    parcelas_total: '0',
    valor: (200 + n) + '.00',
    valor_cents: String((200 + n) * 100),
    email: 'ronaldo@teste.local',
  }),
);

/** Linhas normais, um titulo com 3 parcelas numeradas + 2 clientes simples. */
const NORMAIS = [
  linha({ id: '30001', real_id: '91001', cliente: 'Maria Sync QA', parcela: '1', parcelas_total: '3', data_vencimento: '2026-01-10', email: 'maria.sync@teste.local' }),
  linha({ id: '30002', real_id: '91002', cliente: 'Maria Sync QA', parcela: '2', parcelas_total: '3', data_vencimento: '2026-02-10', email: 'maria.sync@teste.local' }),
  linha({ id: '30003', real_id: '91003', cliente: 'Maria Sync QA', parcela: '3', parcelas_total: '3', data_vencimento: '2026-03-10', email: 'maria.sync@teste.local' }),
  linha({ id: '30010', real_id: '91010', cliente: 'José Distrato QA', eh_distrato: '1', valor: '500.00', valor_cents: '50000', email: 'jose@teste.local' }),
  linha({ id: '30011', real_id: '91011', cliente: 'Antônio Müller QA', telefone: '11988887777' }),
];

const BASE = [...NORMAIS, ...COLAPSO];

function novoUseCase() {
  return (csv) =>
    new RunFinancialSyncUseCase(
      new CsvInadimplentesAdapter(csv),
      new SyncRunsRepository(p),
      new SyncSourceRecordsRepository(p),
      new CustomersRepository(p),
      new FinancialTitlesRepository(p),
      new SyncLockRepository(p),
    );
}

async function contagens() {
  const [clientes, titulos, parcelas, ledger] = await Promise.all([
    p.customer.count(),
    p.financialTitle.count(),
    p.installment.count(),
    p.syncSourceRecord.count(),
  ]);
  return { clientes, titulos, parcelas, ledger };
}

/** Solta o lock entre rodadas — uma rodada que falha no meio deixa ele preso. */
async function liberaLock() {
  await p.syncLock.deleteMany({});
}

async function roda(csv, rotulo) {
  await liberaLock();
  const fabrica = novoUseCase();
  const r = await fabrica(csv).execute('INITIAL_LOAD');
  const c = await contagens();
  console.log(
    `  ${rotulo.padEnd(34)} criadas=${String(r.createdCount).padEnd(5)} ` +
      `puladas=${String(r.skippedCount).padEnd(5)} | parcelas no banco=${c.parcelas} ledger=${c.ledger}`,
  );
  return { r, c };
}

(async () => {
  const inicial = await contagens();
  if (inicial.clientes > 50) {
    console.log('ABORTADO: o alvo tem', inicial.clientes, 'clientes — nao parece o schema de teste.');
    process.exit(1);
  }
  console.log('schema:', SCHEMA, '| antes:', JSON.stringify(inicial));
  console.log('');

  // As parcelas da semente nao passaram pelo sync e por isso nao tem registro
  // no ledger — sem excluir elas, os casos S-15/S-16 acusariam falha em dado
  // que nunca foi responsabilidade do sync.
  const preexistentes = (await p.installment.findMany({ select: { id: true } })).map((i) => i.id);
  console.log('parcelas da semente ignoradas na integridade:', preexistentes.length);
  console.log('');

  const csvBase = escreveCsv(BASE, 'qa-sync-base.csv');

  // ─── rodada 1: carga num schema limpo ────────────────────────────────────
  const r1 = await roda(csvBase, 'rodada 1 (carga inicial)');
  const esperadas = BASE.length;
  reg('S-01', 'carga inicial cria 1 parcela por linha do csv', esperadas, r1.r.createdCount,
    r1.r.createdCount === esperadas, '');

  reg('S-02', 'ledger registra todas as parcelas criadas', esperadas, r1.c.ledger - inicial.ledger,
    r1.c.ledger - inicial.ledger === esperadas, 'sem registro no ledger, a proxima rodada duplica');

  // as 5 linhas com parcela=0 e mesmo vencimento
  const ronaldo = await p.customer.findFirst({
    where: { name: { contains: 'Ronaldo' } },
    select: { id: true, name: true },
  });
  const parcelasRonaldo = ronaldo
    ? await p.installment.count({ where: { financialTitle: { customerId: ronaldo.id } } })
    : 0;
  reg('S-03', '5 linhas com parcela=0 e mesmo vencimento', 5, parcelasRonaldo,
    parcelasRonaldo === 5, 'o Map por chave de correlacao guardava so a ultima');

  reg('S-04', 'acentuacao do csv preservada no banco', 'Ronaldo Acentuação Júnior',
    String(ronaldo?.name), ronaldo?.name === 'Ronaldo Acentuação Júnior',
    'o reparo de mojibake nao pode agir sobre arquivo ja legivel');

  const muller = await p.customer.findFirst({ where: { name: { contains: 'Müller' } }, select: { name: true } });
  reg('S-05', 'trema preservado', 'Antônio Müller QA', String(muller?.name),
    muller?.name === 'Antônio Müller QA', '');

  const distrato = await p.financialTitle.findFirst({
    where: { customer: { name: { contains: 'Distrato' } } },
    select: { isWrittenOff: true },
  });
  reg('S-06', 'titulo distratado marcado', true, distrato?.isWrittenOff,
    distrato?.isWrittenOff === true, '');

  const maria = await p.financialTitle.findFirst({
    where: { customer: { name: { contains: 'Maria Sync' } } },
    select: { id: true, _count: { select: { installments: true } } },
  });
  reg('S-07', '3 linhas do mesmo cliente viram 1 titulo com 3 parcelas', 3,
    maria?._count.installments, maria?._count.installments === 3, '');

  // ─── rodada 2: mesmo csv ─────────────────────────────────────────────────
  const r2 = await roda(csvBase, 'rodada 2 (csv identico)');
  reg('S-08', 'reprocessar o mesmo csv nao cria nada', 0, r2.r.createdCount,
    r2.r.createdCount === 0, 'e o cron das 06:00 rodando sobre a base ja carregada');
  reg('S-09', 'total de parcelas nao muda', r1.c.parcelas, r2.c.parcelas,
    r2.c.parcelas === r1.c.parcelas, '');
  reg('S-10', 'as linhas sao reconhecidas como ja vistas', esperadas, r2.r.skippedCount,
    r2.r.skippedCount === esperadas, '');

  // ─── rodada 3: real_id trocado, id igual ─────────────────────────────────
  // Reproduz o que a origem faz entre exports: real_id e reatribuido, id nao.
  const csvRealIdTrocado = escreveCsv(
    BASE.map((l) => ({ ...l, real_id: String(Number(l.real_id) + 500000) })),
    'qa-sync-realid.csv',
  );
  const r3 = await roda(csvRealIdTrocado, 'rodada 3 (real_id trocado)');
  reg('S-11', 'real_id trocado na origem nao recria as parcelas', 0, r3.r.createdCount,
    r3.r.createdCount === 0,
    'era a causa da duplicacao: chave no real_id, que sobrevive 43% entre exports');
  reg('S-12', 'total de parcelas segue igual ao da rodada 1', r1.c.parcelas, r3.c.parcelas,
    r3.c.parcelas === r1.c.parcelas, '');

  // ─── rodada 4: uma linha nova de verdade ─────────────────────────────────
  const csvComNova = escreveCsv(
    [...BASE, linha({ id: '30099', real_id: '91099', cliente: 'Novo Inadimplente QA', valor: '333.00', valor_cents: '33300', data_vencimento: '2026-05-20' })],
    'qa-sync-nova.csv',
  );
  const r4 = await roda(csvComNova, 'rodada 4 (+1 linha nova)');
  reg('S-13', 'linha nova na origem entra', 1, r4.r.createdCount, r4.r.createdCount === 1,
    'o inverso do S-11: pular o que ja existe nao pode cegar o sync pro que e novo');
  reg('S-14', 'total sobe em exatamente 1', r1.c.parcelas + 1, r4.c.parcelas,
    r4.c.parcelas === r1.c.parcelas + 1, '');

  // ─── integridade final ───────────────────────────────────────────────────
  const orfas = await p.$queryRawUnsafe(
    `SELECT count(*)::int AS n FROM installments i
       LEFT JOIN sync_source_records s ON s."installmentId" = i.id
      WHERE s.id IS NULL AND NOT (i.id = ANY($1::text[]))`,
    preexistentes,
  );
  reg('S-15', 'nenhuma parcela sem registro no ledger', 0, orfas[0].n, orfas[0].n === 0,
    'parcela fora do ledger volta como nova na proxima sincronizacao');

  const duplicadas = await p.$queryRawUnsafe(
    `SELECT count(*)::int AS n FROM (
       SELECT i."financialTitleId", i."sequenceNumber", i."dueDate", i.amount
         FROM installments i WHERE NOT (i.id = ANY($1::text[]))
        GROUP BY 1,2,3,4 HAVING count(*) > 1
     ) t`,
    preexistentes,
  );
  reg('S-16', 'nenhum grupo de parcelas duplicadas', 0, duplicadas[0].n, duplicadas[0].n === 0,
    'chave: titulo + sequencia + vencimento + valor');

  const runs = await p.syncRun.findMany({
    orderBy: { startedAt: 'desc' }, take: 4,
    select: { status: true, createdCount: true, skippedCount: true, errorCount: true },
  });
  const todasOk = runs.length === 4 && runs.every((r) => r.status === 'COMPLETED');
  reg('S-17', 'as 4 rodadas registradas como COMPLETED', '4x COMPLETED',
    runs.map((r) => r.status).join(','), todasOk,
    runs.map((r) => `criadas=${r.createdCount}/puladas=${r.skippedCount}/erros=${r.errorCount}`).join(' '));

  const locks = await p.syncLock.count();
  reg('S-18', 'lock liberado no fim', 0, locks, locks === 0,
    'lock preso recusa a sincronizacao seguinte com "Ja existe uma sincronizacao em execucao"');

  console.log('');
  const falhas = casos.filter((c) => !c.ok);
  console.log('='.repeat(100));
  console.log('SYNC/IDEMPOTENCIA:', casos.length - falhas.length, 'de', casos.length,
    'como esperado |', falhas.length, 'divergencias');
  console.log('='.repeat(100));
  for (const c of casos) {
    console.log(' ', (c.ok ? 'ok  ' : 'FALHA'), c.id.padEnd(6),
      ('esp=' + c.esperado).padEnd(16), ('obt=' + c.obtido).padEnd(16), c.oque.slice(0, 48));
    if (c.detalhe) console.log('           ', c.detalhe);
  }
})()
  .catch((e) => console.log('ERRO GERAL:', String(e && e.message).split('\n').slice(0, 4).join(' | ')))
  .finally(() => p.$disconnect());
