export const NEGOTIATION_STATUS_TO_PRISMA: Record<string, string> = {
  pendente: 'PENDING',
  em_andamento: 'IN_PROGRESS',
  acordado: 'AGREED',
  cancelado: 'CANCELLED',
  concluido: 'COMPLETED',
};

export const NEGOTIATION_STATUS_FROM_PRISMA: Record<string, string> = {
  PENDING: 'pendente',
  IN_PROGRESS: 'em_andamento',
  AGREED: 'acordado',
  CANCELLED: 'cancelado',
  COMPLETED: 'concluido',
};

export function toNegotiationResponse(neg: any) {
  // termFileUrl é key do S3 (ou data URI inteiro, sem S3): não sai na resposta.
  // O arquivo abre por GET /negotiations/:id/term/file, com URL assinada.
  const { coveredInstallments, termFileUrl, ...rest } = neg;
  const paymentMethods = Array.isArray(coveredInstallments)
    ? [
        ...new Set(
          coveredInstallments
            .map((c: any) => c.installment?.financialTitle?.paymentMethod)
            .filter((method: unknown): method is string => !!method),
        ),
      ]
    : undefined;

  return {
    ...rest,
    ...(paymentMethods ? { paymentMethods } : {}),
    hasTermFile: Boolean(termFileUrl),
    status: NEGOTIATION_STATUS_FROM_PRISMA[neg.status] ?? neg.status,
    originalAmount: neg.originalAmount != null ? Number(neg.originalAmount) : null,
    proposedAmount: neg.proposedAmount != null ? Number(neg.proposedAmount) : null,
    discountAmount: neg.discountAmount != null ? Number(neg.discountAmount) : null,
    discountPercent: neg.discountPercent != null ? Number(neg.discountPercent) : null,
    amountRecovered: neg.amountRecovered != null ? Number(neg.amountRecovered) : null,
    remainingBalance: neg.remainingBalance != null ? Number(neg.remainingBalance) : null,
    createdByName: neg.createdBy?.name ?? null,
    campaignName: neg.campaign?.name ?? null,
    paymentPlan: Array.isArray(neg.paymentPlan)
      ? neg.paymentPlan.map((p: any) => ({
          ...p,
          amount: p.amount != null ? Number(p.amount) : null,
          paidAmount: p.paidAmount != null ? Number(p.paidAmount) : null,
        }))
      : neg.paymentPlan,
  };
}
