/**
 * Remove o que a carga abortada de 21/09/2026 criou.
 *
 * Discriminador: createdAt >= CORTE. Verificado antes de rodar — essas linhas
 * têm 0 vínculo com negociação, 0 cobertura de parcela e 0 registro no ledger
 * de sync, e nenhum cliente novo tem autor (a carga deixa createdById null,
 * usuário real preenche).
 *
 * Por que em LOTES e por chave primária: o banco tem statement_timeout de
 * 120s, `installments` não tem índice em createdAt, e um único
 * `DELETE ... WHERE createdAt >= X` varre 109 mil linhas checando chave
 * estrangeira em 21 mil — estoura o limite e sofre rollback (foi o que
 * aconteceu na primeira tentativa). Buscar os ids uma vez e apagar em blocos
 * de 500 pela PK mantém cada statement na casa de milissegundos.
 *
 * Seguro reexecutar: recalcula o que falta a cada rodada.
 *
 *   node ./_limpeza_carga.js              → simulação, não grava
 *   node ./_limpeza_carga.js --aplicar    → executa
 */
require('dotenv/config');
const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();

const CORTE = new Date('2026-09-21T16:10:00.000Z');
const LOTE = 500;
const APLICAR = process.argv.includes('--aplicar');
const BASELINE = { clientes: 9266, titulos: 9711, parcelas: 87814, ledger: 87817 };

const contar = async () => ({
  clientes: await p.customer.count(),
  titulos: await p.financialTitle.count(),
  parcelas: await p.installment.count(),
  ledger: await p.syncSourceRecord.count(),
});

async function apagarEmLotes(rotulo, buscarIds, apagar) {
  const ids = await buscarIds();
  if (ids.length === 0) {
    console.log(`${rotulo}: nada a remover`);
    return 0;
  }
  if (!APLICAR) {
    console.log(`${rotulo}: ${ids.length} a remover (simulação)`);
    return 0;
  }
  let feitos = 0;
  for (let i = 0; i < ids.length; i += LOTE) {
    const bloco = ids.slice(i, i + LOTE);
    const r = await apagar(bloco);
    feitos += r.count;
    const pct = Math.round((feitos / ids.length) * 100);
    process.stdout.write(`\r${rotulo}: ${feitos}/${ids.length} (${pct}%)   `);
  }
  process.stdout.write('\n');
  return feitos;
}

(async () => {
  console.log('ANTES :', JSON.stringify(await contar()));
  console.log(APLICAR ? 'modo: APLICAR\n' : 'modo: SIMULAÇÃO (use --aplicar para executar)\n');

  // Ordem obrigatória: parcela → título → cliente (a dependência é nessa direção).
  await apagarEmLotes(
    'parcelas',
    async () =>
      (
        await p.installment.findMany({
          where: { createdAt: { gte: CORTE } },
          select: { id: true },
        })
      ).map((x) => x.id),
    (ids) => p.installment.deleteMany({ where: { id: { in: ids } } }),
  );

  await apagarEmLotes(
    'titulos ',
    async () =>
      (
        await p.financialTitle.findMany({
          where: { createdAt: { gte: CORTE } },
          select: { id: true },
        })
      ).map((x) => x.id),
    (ids) => p.financialTitle.deleteMany({ where: { id: { in: ids } } }),
  );

  await apagarEmLotes(
    'clientes',
    async () =>
      (
        await p.customer.findMany({
          where: { createdAt: { gte: CORTE }, createdById: null },
          select: { id: true },
        })
      ).map((x) => x.id),
    (ids) => p.customer.deleteMany({ where: { id: { in: ids } } }),
  );

  if (APLICAR) {
    // A run ficou RUNNING; sem encerrar, o lock não libera e o próximo sync é recusado.
    const run = await p.syncRun.updateMany({
      where: { status: 'RUNNING' },
      data: {
        status: 'FAILED',
        errorMessage:
          'Abortada manualmente: a carga duplicava parcelas (o ledger de idempotência não é consultado no modo INITIAL_LOAD).',
        finishedAt: new Date(),
      },
    });
    console.log('runs encerradas como FAILED:', run.count);
  }

  const depois = await contar();
  console.log('\nDEPOIS  :', JSON.stringify(depois));
  console.log('BASELINE:', JSON.stringify(BASELINE));
  const igual = Object.keys(BASELINE).every((k) => depois[k] === BASELINE[k]);
  console.log(igual ? '\n>>> BASE RESTAURADA' : '\n>>> ainda fora do baseline (rode de novo)');
})()
  .catch((e) => console.log('ERRO:', e.message.split('\n').slice(0, 3).join(' | ')))
  .finally(() => p.$disconnect());
