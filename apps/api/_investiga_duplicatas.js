/**
 * Investiga as parcelas duplicadas por (título, sequência, vencimento).
 *
 * Foram de 92 para 178 depois da recarga de 21/09 — 86 novas em 2.652 criadas.
 * A hipótese a testar é deslizamento de groupKey: algum campo de negócio mudou
 * na origem, o agrupamento gerou um título novo, e a parcela entrou de novo
 * sob esse título em vez de casar com a que já existia.
 *
 * Só leitura. Nada é alterado.
 */
require('dotenv/config');
const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();

(async () => {
  const grupos = await p.$queryRawUnsafe(`
    SELECT "financialTitleId", "sequenceNumber", "dueDate", COUNT(*)::int AS n
    FROM installments
    WHERE "deletedAt" IS NULL
    GROUP BY 1,2,3 HAVING COUNT(*) > 1
    ORDER BY n DESC`);
  console.log('grupos com duplicata:', grupos.length);
  console.log('linhas excedentes   :', grupos.reduce((s, g) => s + g.n - 1, 0));

  // Quando cada duplicata foi criada: separa o resíduo de agosto do de hoje.
  const porJanela = await p.$queryRawUnsafe(`
    SELECT
      COUNT(*) FILTER (WHERE "createdAt" < '2026-09-01')::int AS agosto,
      COUNT(*) FILTER (WHERE "createdAt" >= '2026-09-01')::int AS setembro
    FROM installments i
    WHERE i."deletedAt" IS NULL AND EXISTS (
      SELECT 1 FROM installments j
      WHERE j."financialTitleId" = i."financialTitleId"
        AND j."sequenceNumber" = i."sequenceNumber"
        AND j."dueDate" = i."dueDate" AND j.id <> i.id AND j."deletedAt" IS NULL)`);
  console.log('\nparcelas envolvidas, por época de criação:');
  console.log('  criadas em agosto  :', porJanela[0].agosto);
  console.log('  criadas em setembro:', porJanela[0].setembro);

  // Os duplicados são o MESMO título (mesmo groupKey) ou títulos diferentes?
  // Se for o mesmo, a hipótese do groupKey cai.
  console.log('\n─── amostra de 5 grupos, com o ledger de cada parcela ───');
  for (const g of grupos.slice(0, 5)) {
    const parcelas = await p.installment.findMany({
      where: {
        financialTitleId: g.financialTitleId,
        sequenceNumber: g.sequenceNumber,
        dueDate: g.dueDate,
        deletedAt: null,
      },
      select: { id: true, amount: true, status: true, createdAt: true },
      orderBy: { createdAt: 'asc' },
    });
    const titulo = await p.financialTitle.findUnique({
      where: { id: g.financialTitleId },
      select: { description: true, totalInstallments: true, customer: { select: { name: true } } },
    });
    console.log(
      `\n${(titulo?.customer?.name ?? '?').slice(0, 30)} | ${String(titulo?.description ?? '-').slice(0, 20)} | seq=${g.sequenceNumber} venc=${new Date(g.dueDate).toISOString().slice(0, 10)} | ${g.n} parcelas`,
    );
    for (const parc of parcelas) {
      const led = await p.syncSourceRecord.findFirst({
        where: { installmentId: parc.id },
        select: { externalId: true, externalGroupId: true, syncRunId: true },
      });
      console.log(
        '   ',
        parc.createdAt.toISOString().slice(0, 16),
        '| R$', String(parc.amount).padStart(9),
        '|', parc.status.padEnd(10),
        '| externalId:', led?.externalId ?? '(sem ledger)',
      );
      if (led?.externalGroupId) console.log('       groupKey:', led.externalGroupId.slice(0, 80));
    }
  }
})()
  .catch((e) => console.log('ERRO:', e.message.split('\n').slice(0, 3).join(' | ')))
  .finally(() => p.$disconnect());
