// Lista (SOMENTE LEITURA) as negociações parceladas que a aprovação manual
// concluiu indevidamente antes da correção de 07/12/2026: status COMPLETED,
// mais de 1 parcela (ou linha de entrada) e nenhuma cobrança CONFIRMED.
// Não escreve nada no banco.
//
//   node ./scripts/listar-negociacoes-quitadas-indevidamente.js [AAAA-MM-DD]
//
// O argumento é a data mínima de criação (padrão 2026-11-01, início do período medido).
require('dotenv/config');
const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();

const desde = new Date((process.argv[2] || '2026-11-01') + 'T00:00:00-03:00');
if (Number.isNaN(desde.getTime())) {
  console.log('Data inválida. Use AAAA-MM-DD.');
  process.exit(1);
}

(async () => {
  const candidatas = await p.negotiation.findMany({
    where: {
      status: 'COMPLETED',
      deletedAt: null,
      createdAt: { gte: desde },
      OR: [{ plannedInstallments: { gt: 1 } }, { chargePlans: { some: { isDownPayment: true } } }],
    },
    include: {
      customer: { select: { name: true } },
      chargePlans: { select: { isDownPayment: true, status: true, installments: true } },
      payments: { select: { charges: { select: { status: true } } } },
      receipts: { select: { status: true } },
      coveredInstallments: { select: { installment: { select: { status: true } } } },
    },
    orderBy: { updatedAt: 'asc' },
  });

  const contar = (lista, status) => lista.filter((s) => s === status).length;
  const linhas = [];
  for (const n of candidatas) {
    const charges = n.payments.flatMap((pg) => pg.charges.map((c) => c.status));
    if (contar(charges, 'CONFIRMED') > 0) continue; // houve pagamento real: não é o caso do bug
    const parcelas = n.coveredInstallments.map((c) => c.installment.status);
    linhas.push({
      negociacao: n.id,
      aluno: n.customer.name,
      parcelas_planejadas: n.plannedInstallments,
      proposto: Number(n.proposedAmount),
      recebido: Number(n.amountRecovered ?? 0),
      concluida_em: n.updatedAt.toISOString().slice(0, 10),
      comprovantes_validados: contar(n.receipts.map((r) => r.status), 'VALIDATED'),
      cobrancas_canceladas: contar(charges, 'CANCELLED'),
      cobrancas_pendentes: contar(charges, 'PENDING'),
      parcelas_originais_pagas: `${contar(parcelas, 'PAID')}/${parcelas.length}`,
    });
  }

  console.log(`Concluídas sem nenhuma cobrança confirmada, criadas desde ${desde.toISOString().slice(0, 10)}: ${linhas.length}`);
  console.table(linhas);
  console.log('Somente leitura: nada foi alterado.');
})()
  .catch((e) => console.log('ERRO:', e.message.split('\n').slice(0, 3).join(' | ')))
  .finally(() => p.$disconnect());
