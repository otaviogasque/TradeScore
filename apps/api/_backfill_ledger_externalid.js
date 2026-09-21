/**
 * Reescreve o externalId do ledger de sincronização, de `real_id` para `id`.
 *
 * Por quê: `externalIdFor` passou a usar o `id` da tabela do BigQuery, porque o
 * `real_id` é regenerado a cada recarga do ETL (43% de sobrevivência entre
 * 24/08 e 18/09, contra 99% do id). Sem reescrever o ledger, a próxima
 * sincronização não reconheceria NADA do que já foi carregado e reinseriria a
 * carteira inteira — o mesmo efeito que já duplicou uma carga.
 *
 * O valor novo vem do `rawPayload.id` de cada registro, gravado junto na carga
 * original — nada é inventado nem consultado na origem.
 *
 * UPDATE em conjunto, em blocos de 5.000 pela chave primária. A primeira versão
 * fazia um update por linha dentro de transações de 500 e levava mais de 20
 * minutos para 87 mil registros; em conjunto o banco resolve cada bloco em
 * segundos, bem abaixo do statement_timeout de 120s.
 *
 * Idempotente e seguro reexecutar: só toca linhas cujo externalId ainda difere
 * do id de origem, então retomar depois de uma interrupção continua de onde
 * parou.
 *
 *   node ./_backfill_ledger_externalid.js              → simulação
 *   node ./_backfill_ledger_externalid.js --aplicar    → executa
 */
require('dotenv/config');
const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();

const BLOCO = 5000;
const APLICAR = process.argv.includes('--aplicar');

const PENDENTES = `
  SELECT COUNT(*)::int AS n FROM sync_source_records
  WHERE "rawPayload"->>'id' IS NOT NULL
    AND "externalId" <> "rawPayload"->>'id'`;

(async () => {
  const total = await p.syncSourceRecord.count();
  const pendentes = (await p.$queryRawUnsafe(PENDENTES))[0].n;
  console.log('registros no ledger :', total);
  console.log('a reescrever        :', pendentes);
  console.log('ja corretos         :', total - pendentes);

  if (!APLICAR) {
    const amostra = await p.$queryRawUnsafe(`
      SELECT "externalId" AS atual, "rawPayload"->>'id' AS novo
      FROM sync_source_records
      WHERE "rawPayload"->>'id' IS NOT NULL AND "externalId" <> "rawPayload"->>'id'
      LIMIT 5`);
    console.log('\nAmostra (real_id -> id):');
    amostra.forEach((x) => console.log('  ', x.atual, '->', x.novo));
    console.log('\n(simulação — rode com --aplicar para executar)');
    return;
  }

  let feitos = 0;
  for (;;) {
    const t0 = Date.now();
    const afetados = await p.$executeRawUnsafe(`
      UPDATE sync_source_records
      SET "externalId" = "rawPayload"->>'id'
      WHERE id IN (
        SELECT id FROM sync_source_records
        WHERE "rawPayload"->>'id' IS NOT NULL
          AND "externalId" <> "rawPayload"->>'id'
        LIMIT ${BLOCO}
      )`);
    if (afetados === 0) break;
    feitos += afetados;
    console.log(
      `bloco: ${afetados} linhas em ${Date.now() - t0}ms  |  total ${feitos}/${pendentes} (${Math.round((feitos / pendentes) * 100)}%)`,
    );
  }

  const restam = (await p.$queryRawUnsafe(PENDENTES))[0].n;
  console.log('\nreescritos:', feitos);
  console.log('ainda pendentes:', restam);
  console.log(restam === 0 ? '>>> BACKFILL COMPLETO' : '>>> incompleto, rode de novo');
})()
  .catch((e) => console.log('ERRO:', e.message.split('\n').slice(0, 3).join(' | ')))
  .finally(() => p.$disconnect());
