export interface NegotiationSchema {
    customerId: string;
    proposedAmount: number;
    installments: number;
    status: string;
}

export const validateNegotiationSchema = (data: NegotiationSchema): string[] => {
    const errors: string[] = [];
    if (!data.customerId) errors.push('Cliente é obrigatório');
    if (!data.proposedAmount || data.proposedAmount <= 0) errors.push('Valor proposto deve ser maior que zero');
    if (!data.installments || data.installments < 1) errors.push('Número de parcelas deve ser maior que zero');
    return errors;
};

export type NegotiationFormErrors = Partial<Record<'proposedAmount' | 'installments' | 'firstInstallmentDate', string>>;

export function validateNegotiationSimulation(data: {
    proposedAmount: number;
    installments: number;
    firstInstallmentDate: string;
}): NegotiationFormErrors {
    const errors: NegotiationFormErrors = {};
    if (!data.proposedAmount || data.proposedAmount <= 0) {
        errors.proposedAmount = 'Valor total deve ser maior que zero';
    }
    if (!data.installments || data.installments < 1) {
        errors.installments = 'Número de parcelas deve ser maior que zero';
    }
    if (!data.firstInstallmentDate) {
        errors.firstInstallmentDate = 'Data da primeira parcela é obrigatória';
    }
    return errors;
}