export interface PaymentSchema {
    negotiationId: string;
    valor: number;
    paymentMethod: string;
}

export const validatePaymentSchema = (data: PaymentSchema): string[] => {
    const errors: string[] = [];
    if (!data.negotiationId) errors.push('Negociação é obrigatória');
    if (!data.valor || data.valor <= 0) errors.push('Valor deve ser maior que zero');
    if (!data.paymentMethod) errors.push('Forma de pagamento é obrigatória');
    return errors;
};