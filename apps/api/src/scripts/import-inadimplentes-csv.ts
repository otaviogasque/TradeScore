/**
 * Carga de inadimplentes a partir de um CSV exportado do BigQuery.
 *
 * Mesma carga que `sync:financial-initial-load` faria, só que lendo de um
 * arquivo em vez da tabela `leads-ts.Financeiro.inadimplentes`. Usa as MESMAS
 * peças (mapper, grouping strategy, repositórios, RunFinancialSyncUseCase), então
 * o resultado é indistinguível de uma sincronização real — inclusive o ledger
 * em sync_source_records, que é o que garante idempotência quando o sync pelo
 * BigQuery voltar a rodar: as parcelas já carregadas serão puladas, não duplicadas.
 *
 * Como executar (a partir de apps/api):
 *   npm run import:inadimplentes -- "C:/caminho/inadimplentes.csv"
 *       → análise, não grava nada
 *   npm run import:inadimplentes -- "C:/caminho/inadimplentes.csv" --execute
 *       → executa a carga e persiste no Postgres
 *
 * ATENÇÃO: grava no banco apontado por DATABASE_URL_SANDBOX/DIRECT_URL_SANDBOX
 * em apps/api/.env (é o que o schema.prisma lê). Confirme que aponta para o
 * ambiente certo ANTES de usar --execute.
 */

import 'reflect-metadata';
import { PrismaClient } from '@prisma/client';
import { CsvInadimplentesAdapter } from '../modules/financial-sync/infra/csv-inadimplentes.adapter';
import { BigQueryInadimplentesAdapter } from '../modules/financial-sync/infra/bigquery-inadimplentes.adapter';
import { SyncRunsRepository } from '../modules/financial-sync/infra/sync-runs.repository';
import { SyncSourceRecordsRepository } from '../modules/financial-sync/infra/sync-source-records.repository';
import { SyncLockRepository } from '../modules/financial-sync/infra/sync-lock.repository';
import { CustomersRepository } from '../modules/customers/infra/customers.repository';
import { FinancialTitlesRepository } from '../modules/financial-titles/infra/financial-titles.repository';
import { RunFinancialSyncUseCase } from '../modules/financial-sync/application/run-financial-sync.use-case';
import { groupInadimplenteRows } from '../modules/financial-sync/domain/financial-sync.mapper';

const args = process.argv.slice(2);
const EXECUTE = args.includes('--execute');
const CSV_PATH = args.find((a) => !a.startsWith('--'));

async function main(): Promise<void> {
  if (!CSV_PATH) {
    console.error('ERRO: informe o caminho do CSV.');
    console.error('  npm run import:inadimplentes -- "C:/caminho/inadimplentes.csv"');
    process.exit(1);
  }

  const adapter = new CsvInadimplentesAdapter(CSV_PATH);

  console.log(`Lendo ${CSV_PATH}...\n`);
  const rows = await adapter.fetchAll();
  const { groups, rejections } = groupInadimplenteRows(rows);

  const rejectionsByReason = new Map<string, number>();
  for (const rejection of rejections) {
    rejectionsByReason.set(rejection.reason, (rejectionsByReason.get(rejection.reason) ?? 0) + 1);
  }

  const totalInstallments = groups.reduce((sum, g) => sum + g.installments.length, 0);
  const writtenOffGroups = groups.filter((g) => g.title.isWrittenOff).length;
  const groupsMissingContact = groups.filter(
    (g) => !g.customerIdentity.email && !g.customerIdentity.phone,
  ).length;

  console.log('─────────────────────────────────────');
  console.log('Análise do CSV');
  console.log('─────────────────────────────────────');
  console.log(`Linhas na origem          : ${rows.length}`);
  console.log(`Títulos agrupados         : ${groups.length}`);
  console.log(`Parcelas válidas          : ${totalInstallments}`);
  console.log(`Títulos distratados       : ${writtenOffGroups}`);
  console.log(`Clientes sem email/tel.   : ${groupsMissingContact}`);
  console.log(`Linhas rejeitadas         : ${rejections.length}`);

  if (rejectionsByReason.size > 0) {
    console.log('\nMotivos de rejeição:');
    for (const [reason, count] of rejectionsByReason) {
      console.log(`  - ${reason}: ${count}`);
    }
  }

  // O CSV chega com mojibake (ver repairMojibake no adapter). Esta amostra é
  // para conferir a olho que o reparo produziu português legível antes de gravar.
  console.log('\nAmostra de acentuação (confira se está legível):');
  const comAcento = rows.filter((r) => /[À-ÿ]/.test(`${r.customerName} ${r.paymentMethod}`));
  for (const row of comAcento.slice(0, 5)) {
    console.log(`  - ${row.customerName} | ${row.paymentMethod} | ${row.costCenter ?? '-'}`);
  }

  console.log('\nAmostra de até 3 títulos agrupados:');
  for (const group of groups.slice(0, 3)) {
    console.log(
      `  - ${group.customerIdentity.name} | parcelas=${group.installments.length} | ` +
        `distrato=${group.title.isWrittenOff} | groupKey=${group.groupKey}`,
    );
  }

  if (!EXECUTE) {
    console.log('\nModo análise — nada foi gravado no Postgres.');
    console.log('Para executar de fato, rode de novo com --execute.');
    return;
  }

  if (rows.length === 0) {
    console.log('\nNenhuma linha no CSV — carga não será executada.');
    return;
  }

  const prisma = new PrismaClient();
  await prisma.$connect();
  try {
    console.log('\nExecutando carga (INITIAL_LOAD) — isto persiste no Postgres...\n');

    const useCase = new RunFinancialSyncUseCase(
      // O use case tipa o adapter pela classe concreta do BigQuery, e os campos
      // privados dela impedem compatibilidade estrutural. O contrato que ele de
      // fato usa é só `fetchAll()`, que o CsvInadimplentesAdapter cumpre —
      // o cast fica confinado a este script, sem tocar no módulo de produção.
      adapter as unknown as BigQueryInadimplentesAdapter,
      new SyncRunsRepository(prisma as any),
      new SyncSourceRecordsRepository(prisma as any),
      new CustomersRepository(prisma as any),
      new FinancialTitlesRepository(prisma as any),
      new SyncLockRepository(prisma as any),
    );

    const result = await useCase.execute('INITIAL_LOAD');

    console.log('─────────────────────────────────────');
    console.log('Carga concluída');
    console.log('─────────────────────────────────────');
    console.log(JSON.stringify(result, null, 2));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('\nFalha:', err instanceof Error ? err.message : err);
  process.exit(1);
});
