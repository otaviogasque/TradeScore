export type PaymentStatus = 'pendente' | 'pago' | 'expirado';

/** Processing mode: whether the payment is processed manually or automatically */
export type PaymentMethodType = 'manual' | 'automatico';

/** Payment channel / instrument */
export type PaymentMethodMethod =
    | 'transferencia_bancaria'
    | 'boleto'
    | 'cartao_credito'
    | 'pix'
    | 'outro';

export interface PaymentLink {
    id: string;
    negotiationId: string;
    installmentId?: string;
    debtorId: string;
    nome: string;
    valor: number;
    status: PaymentStatus;
    link: string;
    paymentMethod?: string;
    expiresAt?: string;
    createdBy?: string;
    createdAt: string;
}

export interface PaymentMethod {
    id: string;
    name: string;
    enabled: boolean;
    maxInstallments: number;
    minInstallmentValue: number;
    type: PaymentMethodType;
    method: string;
    isInstantPayment: boolean;
    exclusiveToCountry?: string;
    bankName?: string;
    bankAccount?: string;
    bankAgency?: string;
    pixKey?: string;
    createdBy?: string;
    createdAt: string;
    updatedAt: string;
}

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
