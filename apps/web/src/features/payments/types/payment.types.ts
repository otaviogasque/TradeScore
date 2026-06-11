export type PaymentStatus = 'pendente' | 'pago' | 'expirado';
export type PaymentMethodType = 'boleto' | 'cartao' | 'pix' | 'transferencia';

export interface PaymentLinkFilters {
    debtorId?: string;
    negotiationId?: string;
    status?: string;
}

export interface PaymentStats {
    total: number;
    paid: number;
    pending: number;
    expired: number;
    totalValue: number;
    paidValue: number;
}