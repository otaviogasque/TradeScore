import { Prisma } from '@prisma/client';

// Quando uma negociação termina de ser paga (remainingBalance chega a 0), as
// parcelas originais que ela cobre (NegotiationInstallment) são baixadas por
// completo — a diferença entre a soma das parcelas e o valor efetivamente
// recebido (proposedAmount) é o desconto negociado, não uma dívida residual.
export async function completeCoveredInstallmentsTx(
  tx: Prisma.TransactionClient,
  negotiationId: string,
): Promise<void> {
  const links = await tx.negotiationInstallment.findMany({ where: { negotiationId } });
  if (links.length === 0) return;

  const installmentIds = links.map((link) => link.installmentId);
  const installments = await tx.installment.findMany({
    where: { id: { in: installmentIds }, deletedAt: null },
  });
  const now = new Date();

  for (const installment of installments) {
    if (installment.status === 'PAID') continue;
    await tx.installment.update({
      where: { id: installment.id },
      data: { status: 'PAID', paidAmount: installment.amount, paidAt: now },
    });
  }

  await syncFinancialTitleStatuses(tx, [...new Set(installments.map((i) => i.financialTitleId))]);
}

// Ao cancelar uma negociação, as parcelas que ela cobria voltam a ficar em
// aberto (PENDING/OVERDUE conforme o vencimento) — só as que ainda estavam
// RENEGOTIATED por causa dela; as já pagas ou renegociadas por outra
// negociação não são tocadas.
export async function revertCoveredInstallmentsTx(
  tx: Prisma.TransactionClient,
  negotiationId: string,
): Promise<void> {
  const links = await tx.negotiationInstallment.findMany({ where: { negotiationId } });
  if (links.length === 0) return;

  const installmentIds = links.map((link) => link.installmentId);
  const installments = await tx.installment.findMany({
    where: { id: { in: installmentIds }, deletedAt: null },
  });
  const now = new Date();

  for (const installment of installments) {
    if (installment.status !== 'RENEGOTIATED') continue;
    const revertedStatus = installment.dueDate < now ? 'OVERDUE' : 'PENDING';
    await tx.installment.update({ where: { id: installment.id }, data: { status: revertedStatus } });
  }

  await syncFinancialTitleStatuses(tx, [...new Set(installments.map((i) => i.financialTitleId))]);
}

// Ao restaurar uma negociação descartada (soft-delete), as parcelas que ela
// cobria voltam a ficar RENEGOTIATED — inverso de revertCoveredInstallmentsTx.
// Só recobre as que ainda estão em aberto (PENDING/OVERDUE); as que já foram
// pagas ou passaram a ser cobertas por outra negociação enquanto esta estava
// descartada não são tocadas.
export async function recoverInstallmentsTx(
  tx: Prisma.TransactionClient,
  negotiationId: string,
): Promise<void> {
  const links = await tx.negotiationInstallment.findMany({ where: { negotiationId } });
  if (links.length === 0) return;

  const installmentIds = links.map((link) => link.installmentId);
  const installments = await tx.installment.findMany({
    where: { id: { in: installmentIds }, deletedAt: null },
  });

  for (const installment of installments) {
    if (installment.status !== 'PENDING' && installment.status !== 'OVERDUE') continue;
    await tx.installment.update({ where: { id: installment.id }, data: { status: 'RENEGOTIATED' } });
  }

  await syncFinancialTitleStatuses(tx, [...new Set(installments.map((i) => i.financialTitleId))]);
}

// Exportada para a sincronização financeira, que dá parcela futura como paga
// (RunFinancialSyncUseCase) e precisa recalcular o título com a mesma regra.
export async function syncFinancialTitleStatuses(
  tx: Prisma.TransactionClient,
  financialTitleIds: string[],
): Promise<void> {
  for (const financialTitleId of financialTitleIds) {
    const title = await tx.financialTitle.findUnique({ where: { id: financialTitleId } });
    if (!title || title.status === 'WRITTEN_OFF' || title.status === 'CANCELLED') continue;

    const todas = await tx.installment.findMany({
      where: { financialTitleId, deletedAt: null },
    });
    if (todas.length === 0) continue;

    // Parcela CANCELLED (plano trocado na origem — ver
    // SyncSourceRecordsRepository.reconcileUpcomingWithSource) não pesa no
    // status: título com o resto pago está pago. Tudo cancelado = título cancelado.
    const titleInstallments = todas.filter((i) => i.status !== 'CANCELLED');
    if (titleInstallments.length === 0) {
      await tx.financialTitle.update({ where: { id: financialTitleId }, data: { status: 'CANCELLED' } });
      continue;
    }

    const allPaid = titleInstallments.every((i) => i.status === 'PAID');
    const anyInNegotiation = titleInstallments.some((i) => i.status === 'RENEGOTIATED');
    const anyPaid = titleInstallments.some((i) => i.status === 'PAID');

    const status = allPaid
      ? 'PAID'
      : anyInNegotiation
        ? 'IN_NEGOTIATION'
        : anyPaid
          ? 'PARTIALLY_PAID'
          : 'OPEN';

    await tx.financialTitle.update({ where: { id: financialTitleId }, data: { status } });
  }
}
