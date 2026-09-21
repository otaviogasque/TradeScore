/**
 * Deduplica as parcelas que o bug de correlação criou (178 excedentes em 83
 * grupos), reconciliando cada grupo com a origem no BigQuery.
 *
 * Por que não é só "apagar o excedente": nos grupos afetados a origem tem N
 * linhas LEGÍTIMAS e distintas (ids diferentes, conteúdo igual) — o cliente
 * Ronaldo Lessa da Silva tem 5 linhas com vencimento 2019-05-31. O Postgres
 * precisa ficar com exatamente N parcelas, e cada uma tem de ter seu externalId
 * gravado como CREATED no ledger. Apagar de menos deixa duplicata; apagar de
 * mais faz a recarga recriar; deixar externalId sem registro também.
 *
 * PISO DE SEGURANÇA: nenhum grupo é reduzido a zero. Um grupo pode não ter
 * correspondência na origem — o cliente quitou e saiu da carteira, ou o nome
 * divergiu na comparação (acento, espaço). Nos dois casos apagar tudo seria
 * destruir histórico, não deduplicar: o TradeScore mantém parcela quitada de
 * propósito. O alvo de cada grupo é max(1, o que a origem tem), e os grupos sem
 * referência são listados para conferência manual.
 *
 *   node ./_dedup_parcelas.js              → simulação
 *   node ./_dedup_parcelas.js --aplicar    → executa
 */
require('dotenv/config');
const { PrismaClient } = require('@prisma/client');
const { BigQuery } = require('@google-cloud/bigquery');

const APLICAR = process.argv.includes('--aplicar');
const FONTE = 'bigquery_inadimplentes';
const p = new PrismaClient();

function bigquery() {
  const cred = JSON.parse(process.env.BIGQUERY_SERVICE_ACCOUNT);
  return new BigQuery({ projectId: cred.project_id, credentials: cred });
}

const DUPLICADAS = `
  SELECT COALESCE(SUM(c),0)::int AS n FROM (
    SELECT "financialTitleId","sequenceNumber","dueDate",COUNT(*)-1 c
    FROM installments WHERE "deletedAt" IS NULL
    GROUP BY 1,2,3 HAVING COUNT(*)>1) x`;

(async () => {
  const grupos = await p.$queryRawUnsafe(`
    SELECT "financialTitleId", "sequenceNumber", "dueDate", COUNT(*)::int AS n
    FROM installments WHERE "deletedAt" IS NULL
    GROUP BY 1,2,3 HAVING COUNT(*) > 1
    ORDER BY n DESC`);

  console.log('grupos duplicados :', grupos.length);
  console.log('linhas excedentes :', grupos.reduce((s, g) => s + g.n - 1, 0));
  console.log('\nconsultando a origem para saber a contagem correta de cada grupo...\n');

  const bq = bigquery();
  const plano = [];

  for (const g of grupos) {
    const parcelas = await p.installment.findMany({
      where: {
        financialTitleId: g.financialTitleId,
        sequenceNumber: g.sequenceNumber,
        dueDate: g.dueDate,
        deletedAt: null,
      },
      select: { id: true, amount: true, createdAt: true },
      orderBy: { createdAt: 'asc' },
    });

    // O nome usado na consulta vem do rawPayload do ledger, não do
    // Customer.name: o cadastro pode ter sido editado à mão, e o que casa com a
    // origem é o valor que a origem mandou.
    const led = await p.syncSourceRecord.findFirst({
      where: { installmentId: { in: parcelas.map((x) => x.id) } },
      select: { rawPayload: true },
    });
    const cliente = led && led.rawPayload ? led.rawPayload.customerName : null;
    if (!cliente) {
      plano.push({ g, parcelas, esperado: null, cliente: '(sem rawPayload)' });
      continue;
    }

    const venc = new Date(g.dueDate).toISOString().slice(0, 10);
    const [rows] = await bq.query({
      query: `
        SELECT id FROM \`leads-ts.Financeiro.inadimplentes\`
        WHERE cliente = @cliente AND data_vencimento = DATE(@venc) AND parcela = @parcela`,
      // `parcela` é STRING na origem — passar número faz o BigQuery recusar a
      // comparação (não há supertipo comum entre STRING e INT64).
      params: { cliente, venc, parcela: String(g.sequenceNumber) },
    });

    plano.push({
      g,
      parcelas,
      cliente,
      esperado: rows.length,
      alvo: Math.max(1, rows.length),
      semReferencia: rows.length === 0,
      idsOrigem: rows.map((r) => String(r.id)),
    });
  }

  const comPlano = plano.filter((x) => x.esperado !== null);
  const semPayload = plano.length - comPlano.length;
  const semRef = comPlano.filter((x) => x.semReferencia);
  const aRemover = comPlano.reduce((s, x) => s + Math.max(0, x.parcelas.length - x.alvo), 0);

  console.log('RESUMO DO PLANO');
  console.log('  grupos analisados                    :', plano.length);
  console.log('  parcelas a remover                   :', aRemover);
  console.log('  grupos sem rawPayload (ignorados)    :', semPayload);
  console.log('  grupos sem correspondencia na origem :', semRef.length);

  console.log('\nAmostra (cliente | no banco -> alvo | remover):');
  for (const item of comPlano.slice(0, 10)) {
    console.log(
      '  ',
      String(item.cliente).slice(0, 30).padEnd(30),
      String(item.parcelas.length).padStart(3),
      '->',
      String(item.alvo).padStart(3),
      '| remover',
      Math.max(0, item.parcelas.length - item.alvo),
      item.semReferencia ? '  <- sem referencia, piso aplicado' : '',
    );
  }

  if (semRef.length) {
    console.log('\nGrupos sem correspondencia na origem — ficam com 1 parcela, conferir a mao:');
    for (const item of semRef) {
      console.log(
        '  ',
        String(item.cliente).slice(0, 34).padEnd(34),
        'venc',
        new Date(item.g.dueDate).toISOString().slice(0, 10),
        '| no banco:',
        item.parcelas.length,
      );
    }
  }

  if (!APLICAR) {
    console.log('\n(simulacao — nada foi alterado; rode com --aplicar)');
    return;
  }

  // Grava o que sera descartado ANTES de apagar: 92 linhas, com o ledger de
  // cada uma. Torna a operacao reversivel sem depender do dump completo (que e
  // anterior a recarga e ja nao reflete o estado atual).
  const diario = [];
  let removidas = 0;
  let ledgerCriado = 0;

  for (const item of comPlano) {
    const manter = item.parcelas.slice(0, item.alvo);
    const descartar = item.parcelas.slice(item.alvo);

    if (descartar.length > 0) {
      const ids = descartar.map((x) => x.id);
      diario.push({
        titulo: item.g.financialTitleId,
        cliente: item.cliente,
        sequencia: item.g.sequenceNumber,
        vencimento: new Date(item.g.dueDate).toISOString(),
        mantidas: manter.map((x) => x.id),
        descartadas: descartar.map((x) => ({ id: x.id, amount: String(x.amount), createdAt: x.createdAt })),
        ledgerDasDescartadas: await p.syncSourceRecord.findMany({
          where: { installmentId: { in: ids } },
          select: { id: true, externalId: true, action: true, installmentId: true },
        }),
      });
      // O ledger referencia parcela por installmentId; reaponta para uma
      // mantida antes de apagar, senão a FK bloqueia e o histórico se perde.
      await p.syncSourceRecord.updateMany({
        where: { installmentId: { in: ids } },
        data: { installmentId: manter[0].id },
      });
      await p.negotiationInstallment.deleteMany({ where: { installmentId: { in: ids } } });
      const r = await p.installment.deleteMany({ where: { id: { in: ids } } });
      removidas += r.count;
    }

    // Cada id da origem precisa de um CREATED no ledger, senão a próxima
    // recarga recria a parcela. Distribui os ids entre as parcelas mantidas.
    for (let i = 0; i < item.idsOrigem.length; i++) {
      const externalId = item.idsOrigem[i];
      const destino = manter[i % manter.length];
      const existe = await p.syncSourceRecord.findFirst({
        where: { sourceSystem: FONTE, externalId, action: 'CREATED' },
        select: { id: true },
      });
      if (existe) continue;
      const modelo = await p.syncSourceRecord.findFirst({
        where: { installmentId: destino.id },
        select: { syncRunId: true, externalGroupId: true, financialTitleId: true, rawPayload: true },
      });
      if (!modelo) continue;
      await p.syncSourceRecord.create({
        data: {
          syncRunId: modelo.syncRunId,
          sourceSystem: FONTE,
          externalId,
          externalGroupId: modelo.externalGroupId,
          action: 'CREATED',
          financialTitleId: modelo.financialTitleId,
          installmentId: destino.id,
          rawPayload: modelo.rawPayload,
        },
      });
      ledgerCriado++;
    }
  }

  const arquivo = require('node:path').join(
    require('node:os').tmpdir(),
    'dedup-parcelas-descartadas-' + Date.now() + '.json',
  );
  require('node:fs').writeFileSync(arquivo, JSON.stringify(diario, null, 2));
  console.log('\ndiario do que foi descartado:', arquivo);

  const resto = (await p.$queryRawUnsafe(DUPLICADAS))[0].n;
  console.log('\nparcelas removidas        :', removidas);
  console.log('registros de ledger criados:', ledgerCriado);
  console.log('duplicatas restantes      :', resto);
})()
  .catch((e) => console.log('ERRO:', e.message.split('\n').slice(0, 3).join(' | ')))
  .finally(() => p.$disconnect());
