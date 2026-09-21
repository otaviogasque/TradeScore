// Verifica se as linhas criadas pela carga abortada estão isoladas de qualquer
// atividade real (negociação, cobertura de parcela, ledger de sync).
require('dotenv/config');
const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();
const CORTE = '2026-09-21T16:10:00Z';

const CONSULTAS = [
  [
    'titulos novos referenciados por negociacao',
    `SELECT COUNT(*)::int AS n FROM financial_titles t
     WHERE t."createdAt" >= '${CORTE}'
       AND EXISTS (SELECT 1 FROM negotiations g WHERE g."financialTitleId" = t.id)`,
  ],
  [
    'clientes novos referenciados por negociacao',
    `SELECT COUNT(*)::int AS n FROM customers c
     WHERE c."createdAt" >= '${CORTE}'
       AND EXISTS (SELECT 1 FROM negotiations g WHERE g."customerId" = c.id)`,
  ],
  [
    'parcelas novas no ledger de sync',
    `SELECT COUNT(*)::int AS n FROM sync_source_records s
     JOIN installments i ON i.id = s."installmentId"
     WHERE i."createdAt" >= '${CORTE}'`,
  ],
  [
    'titulos novos no ledger de sync',
    `SELECT COUNT(*)::int AS n FROM sync_source_records s
     JOIN financial_titles t ON t.id = s."financialTitleId"
     WHERE t."createdAt" >= '${CORTE}'`,
  ],
  [
    'parcelas anteriores tocadas pela carga (updatedAt recente, createdAt antigo)',
    `SELECT COUNT(*)::int AS n FROM installments
     WHERE "createdAt" < '${CORTE}' AND "updatedAt" >= '${CORTE}'`,
  ],
  [
    'titulos anteriores tocados pela carga',
    `SELECT COUNT(*)::int AS n FROM financial_titles
     WHERE "createdAt" < '${CORTE}' AND "updatedAt" >= '${CORTE}'`,
  ],
  [
    'clientes anteriores tocados pela carga',
    `SELECT COUNT(*)::int AS n FROM customers
     WHERE "createdAt" < '${CORTE}' AND "updatedAt" >= '${CORTE}'`,
  ],
];

(async () => {
  for (const [rotulo, sql] of CONSULTAS) {
    try {
      const r = await p.$queryRawUnsafe(sql);
      console.log(String(r[0].n).padStart(7), '|', rotulo);
    } catch (e) {
      console.log('  ERRO |', rotulo, '::', String(e.message).split('\n').find((l) => l.includes('does not exist')) || String(e.message).slice(0, 120));
    }
  }
})()
  .catch((e) => console.log('ERRO GERAL:', e.message))
  .finally(() => p.$disconnect());
