// Espelho de LONG_INSTALLMENTS_APPROVAL_THRESHOLD (api/negotiations/domain/negotiation-rules.ts):
// a partir de 24 parcelas, somando todas as formas de pagamento (entrada inclusa),
// a negociação pode ser salva, mas passa pela mesma aprovação do desconto acima do teto.
export const LONG_INSTALLMENTS_APPROVAL_THRESHOLD = 24;

export function requiresInstallmentsApproval(installments: number | null | undefined): boolean {
    return (installments ?? 0) >= LONG_INSTALLMENTS_APPROVAL_THRESHOLD;
}

/**
 * Mesma decisão do backend (needsInstallmentsApproval) para gerar cobranças com
 * mais parcelas do que a negociação tinha: PENDING/REJECTED já estão travadas, e
 * APPROVED só cobre até o número de parcelas aprovado.
 */
export function needsInstallmentsApproval(
    status: string | null | undefined,
    approvedInstallments: number | null | undefined,
    installments: number,
): boolean {
    if (!requiresInstallmentsApproval(installments)) return false;
    if (status === 'PENDING' || status === 'REJECTED') return false;
    if (status === 'APPROVED' && (approvedInstallments ?? 0) >= installments) return false;
    return true;
}
