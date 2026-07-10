/**
 * Script TEMPORÁRIO de validação da carga inicial (INITIAL_LOAD) do módulo
 * financial-sync (BigQuery `leads-ts.Financeiro.inadimplentes` → Postgres).
 *
 * Não altera nada da arquitetura do módulo — apenas instancia as peças já
 * existentes (adapter, mapper, repositórios, use case) manualmente, do mesmo
 * jeito que o Nest faria via injeção de dependência, para permitir validar o
 * domínio antes de expor a carga inicial via API/scheduler.
 *
 * Como executar:
 *   npm run sync:financial-initial-load                  (análise — não grava nada)
 *   npm run sync:financial-initial-load -- --execute      (executa a carga real, persiste no Postgres)
 *
 * Variáveis de ambiente necessárias em apps/api/.env:
 *   DATABASE_URL / DIRECT_URL
 *   BIGQUERY_SERVICE_ACCOUNT  (ou BIGQUERY_PROJECT_ID + BIGQUERY_CLIENT_EMAIL + BIGQUERY_PRIVATE_KEY)
 *
 * Este arquivo (e a entrada correspondente em package.json) pode ser removido
 * depois que a carga inicial for validada.
 */

import "reflect-metadata";
import { PrismaService } from "../infra/prisma/prisma.service";
import { BigQueryService } from "../infra/bigquery/bigquery.service";
import { BigQueryInadimplentesAdapter } from "../modules/financial-sync/infra/bigquery-inadimplentes.adapter";
import { SyncRunsRepository } from "../modules/financial-sync/infra/sync-runs.repository";
import { SyncSourceRecordsRepository } from "../modules/financial-sync/infra/sync-source-records.repository";
import { SyncLockRepository } from "../modules/financial-sync/infra/sync-lock.repository";
import { CustomersRepository } from "../modules/customers/infra/customers.repository";
import { FinancialTitlesRepository } from "../modules/financial-titles/infra/financial-titles.repository";
import { RunFinancialSyncUseCase } from "../modules/financial-sync/application/run-financial-sync.use-case";
import { groupInadimplenteRows } from "../modules/financial-sync/domain/financial-sync.mapper";
import { InadimplenteSourceRow } from "../modules/financial-sync/domain/inadimplente-source-row";

const EXECUTE = process.argv.includes("--execute");

async function analyze(adapter: BigQueryInadimplentesAdapter) {
  console.log("🔎  Buscando linhas em leads-ts.Financeiro.inadimplentes...\n");
  const rows: InadimplenteSourceRow[] = await adapter.fetchAll();
  const { groups, rejections } = groupInadimplenteRows(rows);

  const rejectionsByReason = new Map<string, number>();
  for (const rejection of rejections) {
    rejectionsByReason.set(
      rejection.reason,
      (rejectionsByReason.get(rejection.reason) ?? 0) + 1,
    );
  }

  const totalInstallments = groups.reduce(
    (sum, group) => sum + group.installments.length,
    0,
  );
  const writtenOffGroups = groups.filter(
    (group) => group.title.isWrittenOff,
  ).length;
  const groupsMissingContact = groups.filter(
    (group) => !group.customerIdentity.email && !group.customerIdentity.phone,
  ).length;

  console.log("─────────────────────────────────────");
  console.log("📊  Análise de domínio (dry-run — nada foi gravado)");
  console.log("─────────────────────────────────────");
  console.log(`Linhas na origem          : ${rows.length}`);
  console.log(`Títulos agrupados         : ${groups.length}`);
  console.log(`Parcelas válidas          : ${totalInstallments}`);
  console.log(`Títulos distratados       : ${writtenOffGroups}`);
  console.log(`Clientes sem email/tel.   : ${groupsMissingContact}`);
  console.log(`Linhas rejeitadas         : ${rejections.length}`);

  if (rejectionsByReason.size > 0) {
    console.log("\nMotivos de rejeição:");
    for (const [reason, count] of rejectionsByReason) {
      console.log(`  - ${reason}: ${count}`);
    }
  }

  console.log("\nAmostra de até 3 títulos agrupados:");
  for (const group of groups.slice(0, 3)) {
    console.log(
      `  - ${group.customerIdentity.name} | parcelas=${group.installments.length} | ` +
        `distrato=${group.title.isWrittenOff} | groupKey=${group.groupKey}`,
    );
  }

  return { rows, groups, rejections };
}

async function main() {
  const prisma = new PrismaService();
  await prisma.$connect();
  const bigQueryService = new BigQueryService();

  try {
    const adapter = new BigQueryInadimplentesAdapter(bigQueryService);
    const { rows } = await analyze(adapter);

    if (!EXECUTE) {
      console.log(
        "\nℹ️  Modo análise (default) — nenhum dado foi persistido no Postgres.",
      );
      console.log(
        "   Para executar a carga inicial de fato, rode novamente com --execute.",
      );
      return;
    }

    if (rows.length === 0) {
      console.log(
        "\nℹ️  Nenhuma linha encontrada na origem — carga inicial não será executada.",
      );
      return;
    }

    console.log(
      "\n🚀  Executando carga inicial (INITIAL_LOAD) — isto vai persistir dados no Postgres...\n",
    );

    const useCase = new RunFinancialSyncUseCase(
      adapter,
      new SyncRunsRepository(prisma),
      new SyncSourceRecordsRepository(prisma),
      new CustomersRepository(prisma),
      new FinancialTitlesRepository(prisma),
      new SyncLockRepository(prisma),
    );

    const result = await useCase.execute("INITIAL_LOAD");

    console.log("─────────────────────────────────────");
    console.log("✅  Carga inicial concluída");
    console.log("─────────────────────────────────────");
    console.log(JSON.stringify(result, null, 2));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("\n💥  Falha fatal:", err instanceof Error ? err.message : err);
  process.exit(1);
});
