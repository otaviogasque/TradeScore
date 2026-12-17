// Corrige as negociações parceladas que a aprovação manual concluiu indevidamente
// antes da correção de 07/12/2026 (ver listar-negociacoes-quitadas-indevidamente.js).
//
// SIMULAÇÃO por padrão: sem --aplicar nada é gravado.
//
//   node ./scripts/corrigir-negociacoes-quitadas-indevidamente.js [opções]
//
//   --negociacao=<id>   só esta negociação (repetível)
//   --desde=AAAA-MM-DD  data mínima de criação (padrão 2026-11-01)
//   --aplicar           grava (exige --backup)
//   --backup=<arquivo>  JSON com o estado ANTES, gravado antes de qualquer alteração
//   --entrada=<id>:<valor>  entrada paga por fora (R$) de negociação SEM linha de
//                       entrada, informada pela Cobrança (repetível)
//
// O que faz, por negociação (o estado que a regra nova de 07/12 produziria):
//   - COM linha de entrada: recebido = valor da entrada; saldo = proposto - entrada;
//     status AGREED ("Acordado").
//   - SEM linha de entrada: recebido = 0; saldo = proposto; status IN_PROGRESS.
//     Fica marcada "REVISAR": só a Cobrança sabe o que o comprovante provou.
//   - Parcelas originais que o bug marcou como PAID voltam a RENEGOTIATED (só as
//     pagas no mesmo dia da conclusão, com paidAmount = amount); e o status do
//     título financeiro é recalculado.
//
// O que NÃO faz (aparece como aviso na saída):
//   - Não recria cobranças canceladas: o cancelamento já aconteceu no gateway
//     (Asaas/Cielo/PayPal). Quem ficou sem cobrança futura precisa de novas
//     cobranças geradas pela tela de negociação.
//   - Não mexe em comprovantes, comissão (a tela recalcula sobre o recebido) nem
//     no que já foi devolvido ao BigQuery como "concluído".
require('dotenv/config');
const fs = require('fs');
const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();

const args = process.argv.slice(2);
const flag = (nome) => args.find((a) => a.startsWith(`--${nome}=`))?.split('=').slice(1).join('=');
const aplicar = args.includes('--aplicar');
const backup = flag('backup');
const ids = args.filter((a) => a.startsWith('--negociacao=')).map((a) => a.split('=')[1]);
const entradasInformadas = new Map(
  args.filter((a) => a.startsWith('--entrada=')).map((a) => {
    const [id, valor] = a.slice('--entrada='.length).split(':');
    return [id, Number(String(valor).replace(',', '.'))];
  }),
);
if ([...entradasInformadas.values()].some((v) => !(v > 0))) {
  console.log('Valor inválido em --entrada. Use --entrada=<id>:<valor>, ex.: --entrada=46f4...:506.33');
  process.exit(1);
}
const desde = new Date((flag('desde') || '2026-11-01') + 'T00:00:00-03:00');

if (Number.isNaN(desde.getTime())) {
  console.log('Data inválida em --desde. Use AAAA-MM-DD.');
  process.exit(1);
}
if (aplicar && !backup) {
  console.log('--aplicar exige --backup=<arquivo.json> (estado antes da alteração).');
  process.exit(1);
}

const round2 = (n) => Math.round(n * 100) / 100;
const dia = (d) => d.toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
const PLANOS_SEM_EMISSAO = ['FAILED', 'SKIPPED'];

const include = {
  customer: { select: { name: true } },
  chargePlans: true,
  payments: { select: { charges: { select: { status: true } } } },
  coveredInstallments: { select: { installment: true } },
};

// Mesmo critério da listagem: concluída, parcelada, sem nenhuma cobrança CONFIRMED.
async function candidatas(db) {
  const lista = await db.negotiation.findMany({
    where: {
      ...(ids.length ? { id: { in: ids } } : {}),
      status: 'COMPLETED',
      deletedAt: null,
      createdAt: { gte: desde },
      OR: [{ plannedInstallments: { gt: 1 } }, { chargePlans: { some: { isDownPayment: true } } }],
    },
    include,
    orderBy: { updatedAt: 'asc' },
  });
  return lista.filter((n) => !n.payments.some((pg) => pg.charges.some((c) => c.status === 'CONFIRMED')));
}

function planejar(n) {
  const proposto = Number(n.proposedAmount);
  const entradas = n.chargePlans.filter((pl) => pl.isDownPayment && !PLANOS_SEM_EMISSAO.includes(pl.status));
  const valorEntrada = round2(entradas.reduce((s, pl) => s + Number(pl.totalValueBrl ?? pl.totalValue ?? 0), 0));
  const diaConclusao = dia(n.updatedAt);

  const parcelas = n.coveredInstallments.map(({ installment: i }) => {
    const pagaPeloBug =
      i.status === 'PAID' && i.paidAt && dia(i.paidAt) === diaConclusao && Number(i.paidAmount) === Number(i.amount);
    return { id: i.id, titulo: i.financialTitleId, status: i.status, valor: Number(i.amount), reverter: !!pagaPeloBug };
  });

  const avisos = [];
  const cancelados = n.payments.flatMap((pg) => pg.charges).filter((c) => c.status === 'CANCELLED').length;
  const pendentes = n.payments.flatMap((pg) => pg.charges).filter((c) => c.status === 'PENDING').length;
  if (cancelados > 0 && pendentes === 0) avisos.push(`${cancelados} cobrança(s) cancelada(s) no gateway e nenhuma ativa: gerar novas cobranças`);
  if (cancelados === 0 && pendentes === 0) avisos.push('nenhuma cobrança ativa: gerar as cobranças do acordo');

  if (entradas.length === 0 && entradasInformadas.has(n.id)) {
    const informada = round2(entradasInformadas.get(n.id));
    if (informada >= proposto) return { alvo: null, parcelas, avisos, revisar: 'entrada informada cobre o valor proposto: não alterar' };
    return { alvo: { status: 'AGREED', amountRecovered: informada, remainingBalance: round2(proposto - informada) }, parcelas, avisos, revisar: null };
  }
  if (entradas.length === 0) {
    return { alvo: { status: 'IN_PROGRESS', amountRecovered: 0, remainingBalance: proposto }, parcelas, avisos, revisar: 'sem linha de entrada: confirmar com a Cobrança o que o comprovante provou' };
  }
  if (valorEntrada >= proposto) {
    return { alvo: null, parcelas, avisos, revisar: 'a entrada cobre o valor proposto: a conclusão pode estar correta, não alterar' };
  }
  return {
    alvo: { status: 'AGREED', amountRecovered: valorEntrada, remainingBalance: round2(proposto - valorEntrada) },
    parcelas, avisos, revisar: null,
  };
}

// Mesma regra de syncFinancialTitleStatuses (negotiation-installments.ts).
// shortcut: copiada em JS puro; se a regra mudar lá, atualizar aqui.
async function recalcularTitulo(tx, financialTitleId) {
  const titulo = await tx.financialTitle.findUnique({ where: { id: financialTitleId } });
  if (!titulo || titulo.status === 'WRITTEN_OFF' || titulo.status === 'CANCELLED') return null;
  const todas = (await tx.installment.findMany({ where: { financialTitleId, deletedAt: null } })).filter((i) => i.status !== 'CANCELLED');
  if (todas.length === 0) return null;
  const status = todas.every((i) => i.status === 'PAID') ? 'PAID'
    : todas.some((i) => i.status === 'RENEGOTIATED') ? 'IN_NEGOTIATION'
    : todas.some((i) => i.status === 'PAID') ? 'PARTIALLY_PAID' : 'OPEN';
  await tx.financialTitle.update({ where: { id: financialTitleId }, data: { status } });
  return status;
}

(async () => {
  const lista = await candidatas(p);
  console.log(`${aplicar ? 'APLICANDO' : 'SIMULAÇÃO (nada será gravado)'} — ${lista.length} negociação(ões)\n`);

  const planos = lista.map((n) => ({ n, plano: planejar(n) }));
  for (const { n, plano } of planos) {
    const rev = plano.parcelas.filter((x) => x.reverter).length;
    console.log(`• ${n.customer.name}  [${n.id}]`);
    console.log(`    hoje:  COMPLETED, recebido ${n.amountRecovered}, saldo ${n.remainingBalance}`);
    console.log(plano.alvo
      ? `    depois: ${plano.alvo.status}, recebido ${plano.alvo.amountRecovered}, saldo ${plano.alvo.remainingBalance}`
      : '    depois: (sem alteração)');
    console.log(`    parcelas originais: ${rev} de ${plano.parcelas.length} voltam a RENEGOTIATED` +
      (rev < plano.parcelas.length ? ` (${plano.parcelas.length - rev} mantidas: não foram pagas pelo bug)` : ''));
    if (plano.revisar) console.log(`    REVISAR: ${plano.revisar}`);
    for (const a of plano.avisos) console.log(`    AVISO: ${a}`);
    console.log();
  }

  if (!aplicar) {
    console.log('Simulação: nada foi alterado. Para gravar: --aplicar --backup=<arquivo.json>');
    return;
  }

  fs.writeFileSync(backup, JSON.stringify(
    planos.map(({ n }) => ({
      id: n.id, status: n.status, amountRecovered: n.amountRecovered, remainingBalance: n.remainingBalance, updatedAt: n.updatedAt,
      parcelas: n.coveredInstallments.map(({ installment: i }) => ({ id: i.id, status: i.status, paidAmount: i.paidAmount, paidAt: i.paidAt })),
    })), null, 2));
  console.log(`Backup do estado anterior gravado em ${backup}\n`);

  let corrigidas = 0;
  for (const { n, plano } of planos) {
    if (!plano.alvo) { console.log(`- ${n.customer.name}: pulada (${plano.revisar})`); continue; }
    await p.$transaction(async (tx) => {
      // Reconfere dentro da transação: mudou desde a listagem? não grava.
      const atual = await tx.negotiation.findUniqueOrThrow({ where: { id: n.id } });
      if (atual.status !== 'COMPLETED') throw new Error(`status agora é ${atual.status}`);
      const confirmadas = await tx.charge.count({ where: { status: 'CONFIRMED', payment: { negotiationId: n.id } } });
      if (confirmadas > 0) throw new Error('surgiu cobrança confirmada');

      await tx.negotiation.update({ where: { id: n.id }, data: plano.alvo });
      const reverter = plano.parcelas.filter((x) => x.reverter);
      for (const x of reverter) {
        await tx.installment.update({ where: { id: x.id }, data: { status: 'RENEGOTIATED', paidAmount: null, paidAt: null } });
      }
      for (const t of new Set(reverter.map((x) => x.titulo))) await recalcularTitulo(tx, t);
    }).then(() => { corrigidas++; console.log(`✔ ${n.customer.name}: corrigida`); })
      .catch((e) => console.log(`✘ ${n.customer.name}: NÃO alterada (${e.message})`));
  }
  console.log(`\n${corrigidas} de ${planos.length} corrigida(s).`);
})()
  .catch((e) => console.log('ERRO:', e.message.split('\n').slice(0, 3).join(' | ')))
  .finally(() => p.$disconnect());
