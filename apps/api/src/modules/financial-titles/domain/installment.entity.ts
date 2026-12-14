import { isSinglePaymentAgreement } from '../../negotiations/domain/renegotiation-flow';

/**
 * paymentInReview: parcela RENEGOTIATED cuja negociação ativa é só o pagamento
 * dela (uma parcela, sem entrada — isSinglePaymentAgreement). A tela mostra
 * "Pagamento em análise" em vez de "Renegociado": o aluno pagou, falta a
 * confirmação (pedido da Cobrança, 07/12/2026). O status gravado não muda.
 *
 * negotiationCoverage só vem quando a consulta inclui (findByCustomer) e não
 * sai na resposta.
 */
export function toInstallmentResponse(installment: any) {
  const { negotiationCoverage, ...rest } = installment;
  const paymentInReview =
    rest.status === 'RENEGOTIATED' &&
    Array.isArray(negotiationCoverage) &&
    negotiationCoverage.length > 0 &&
    negotiationCoverage.every((c: any) => c.negotiation && isSinglePaymentAgreement(c.negotiation, c.negotiation.chargePlans ?? []));
  return {
    ...rest,
    amount: rest.amount != null ? Number(rest.amount) : null,
    paidAmount: rest.paidAmount != null ? Number(rest.paidAmount) : null,
    ...(paymentInReview && { paymentInReview: true }),
  };
}
