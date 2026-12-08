import { toInstallmentResponse } from './installment.entity';

export function toFinancialTitleResponse(title: any) {
  const installments = Array.isArray(title.installments)
    ? title.installments.map(toInstallmentResponse)
    : undefined;
  // Título "em negociação" só por pagamento de parcela (todas as renegociadas
  // estão em análise de pagamento): a tela mostra "Pagamento em análise".
  const renegociadas = (installments ?? []).filter((i: any) => i.status === 'RENEGOTIATED');
  const paymentInReview =
    title.status === 'IN_NEGOTIATION' && renegociadas.length > 0 && renegociadas.every((i: any) => i.paymentInReview);
  return {
    ...title,
    totalAmount: title.totalAmount != null ? Number(title.totalAmount) : null,
    installments,
    ...(paymentInReview && { paymentInReview: true }),
  };
}
