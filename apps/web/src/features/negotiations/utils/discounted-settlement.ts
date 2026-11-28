/**
 * Quitação com desconto: o aluno paga a dívida inteira com desconto, de uma vez
 * — uma única parcela, sem linha de entrada. Não há boleto futuro nem
 * parcelamento a formalizar, então o termo de renegociação não se aplica.
 *
 * Mesma regra do backend (isDiscountedSettlement em
 * apps/api/src/modules/negotiations/domain/renegotiation-flow.ts) — é o backend
 * que decide se o boleto sai sem termo; aqui é só para a tela contar a mesma
 * história.
 */
const PLANOS_SEM_EMISSAO = ['FAILED', 'SKIPPED'];

export function isDiscountedSettlement(
    negotiation: {
        plannedInstallments?: number | null;
        originalAmount?: number | null;
        proposedAmount?: number | null;
        discountAmount?: number | null;
    },
    plans?: Array<{ isDownPayment?: boolean; installments?: number; status?: string }>,
): boolean {
    if ((negotiation.plannedInstallments ?? 0) !== 1) return false;

    const original = Number(negotiation.originalAmount ?? 0);
    const proposed = Number(negotiation.proposedAmount ?? 0);
    const desconto = Number(negotiation.discountAmount ?? 0);
    const temDesconto = desconto > 0 || (proposed > 0 && proposed < original);
    if (!temDesconto) return false;

    if (!plans) return true;
    const validos = plans.filter((p) => !p.status || !PLANOS_SEM_EMISSAO.includes(p.status));
    if (validos.length === 0) return true;
    if (validos.some((p) => p.isDownPayment)) return false;
    return validos.reduce((soma, p) => soma + (p.installments ?? 1), 0) === 1;
}
