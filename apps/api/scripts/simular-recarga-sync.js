/**
 * Prevê o resultado de uma recarga SEM tocar no banco.
 *
 * Usa as peças reais do pipeline — o adapter de CSV, o agrupamento do mapper e
 * as DUAS consultas de idempotência que o RunFinancialSyncUseCase faz
 * (findCreatedExternalIds e findFinancialTitleIdsByGroupKeys) — então o número
 * previsto aqui é o que a carga de verdade faria.
 *
 * Existe porque a última carga duplicou: antes de repetir, o número tem de ser
 * previsto e conferido.
 */
require('dotenv/config');
const { PrismaClient } = require('@prisma/client');
const { CsvInadimplentesAdapter } = require('../dist/src/modules/financial-sync/infra/csv-inadimplentes.adapter');
const { groupInadimplenteRows, externalIdFor } = require('../dist/src/modules/financial-sync/domain/financial-sync.mapper');
const { BIGQUERY_INADIMPLENTES_SOURCE } = require('../dist/src/modules/financial-sync/domain/inadimplente-source-row');
const { SyncSourceRecordsRepository } = require('../dist/src/modules/financial-sync/infra/sync-source-records.repository');

const CSV = process.argv[2];
if (!CSV) {
  console.log('uso: node ./_simula_recarga.js <caminho-do-csv>');
  process.exit(1);
}

const p = new PrismaClient();

(async () => {
  const rows = await new CsvInadimplentesAdapter(CSV).fetchAll();
  const { groups, rejections } = groupInadimplenteRows(rows);

  const todosExternalIds = groups.flatMap((g) => g.installments.map((i) => externalIdFor(i.sourceRow)));

  // Usa o REPOSITORIO de producao, nao uma reimplementacao: ele ja quebra o IN
  // em lotes (89 mil valores estouram o limite de parametros do Postgres) e e
  // exatamente o que o RunFinancialSyncUseCase chama.
  const repo = new SyncSourceRecordsRepository(p);
  const criados = await repo.findCreatedExternalIds(BIGQUERY_INADIMPLENTES_SOURCE, todosExternalIds);

  const groupKeys = groups.map((g) => g.groupKey);
  const mapaTitulos = await repo.findFinancialTitleIdsByGroupKeys(BIGQUERY_INADIMPLENTES_SOURCE, groupKeys);
  const comTitulo = new Set([...mapaTitulos.keys()]);

  let novas = 0;
  let puladas = 0;
  let gruposTituloNovo = 0;
  let gruposTituloReaproveitado = 0;
  let gruposSemNada = 0;

  for (const g of groups) {
    const dasNovas = g.installments.filter((i) => !criados.has(externalIdFor(i.sourceRow)));
    novas += dasNovas.length;
    puladas += g.installments.length - dasNovas.length;
    if (dasNovas.length === 0) {
      gruposSemNada++;
      continue;
    }
    if (comTitulo.has(g.groupKey)) gruposTituloReaproveitado++;
    else gruposTituloNovo++;
  }

  const linha = (r, v) => console.log(String(r).padEnd(38), String(v).padStart(8));

  console.log('\n─── PREVISÃO DA RECARGA ' + '─'.repeat(22));
  linha('linhas na origem', rows.length);
  linha('grupos (títulos) na origem', groups.length);
  linha('linhas rejeitadas', rejections.length);
  console.log();
  linha('parcelas que seriam CRIADAS', novas);
  linha('parcelas que seriam PULADAS', puladas);
  console.log();
  linha('títulos NOVOS a criar', gruposTituloNovo);
  linha('títulos reaproveitados', gruposTituloReaproveitado);
  linha('grupos sem nada a fazer', gruposSemNada);
  console.log('─'.repeat(46));

  const pct = ((puladas / (novas + puladas)) * 100).toFixed(1);
  console.log(`\nidempotência: ${pct}% das parcelas da origem já reconhecidas.`);
  if (novas > 10000) {
    console.log('ATENÇÃO: número alto de parcelas novas — não recarregue antes de entender.');
  }
  console.log('\nNada foi gravado.');
})()
  .catch((e) => console.log('ERRO:', e.message.split('\n').slice(0, 3).join(' | ')))
  .finally(() => p.$disconnect());
