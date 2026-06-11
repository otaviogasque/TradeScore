export interface NegotiationSchema {
    debtorId: string;
    proposedAmount: number;
    installments: number;
    status: string;
}

export const validateNegotiationSchema = (data: NegotiationSchema): string[] => {
    const errors: string[] = [];
    if (!data.debtorId) errors.push('Devedor é obrigatório');
    if (!data.proposedAmount || data.proposedAmount <= 0) errors.push('Valor proposto deve ser maior que zero');
    if (!data.installments || data.installments < 1) errors.push('Número de parcelas deve ser maior que zero');
    return errors;
};