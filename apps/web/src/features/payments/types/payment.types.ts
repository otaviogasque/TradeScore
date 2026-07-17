export type PaymentStatus = 'pendente' | 'pago' | 'expirado' | 'cancelado';

/** Processing mode: whether the payment is processed manually or automatically */
export type PaymentMethodType = 'manual' | 'automatico';

/** Payment channel / instrument */
export type PaymentMethodMethod =
    | 'transferencia_bancaria'
    | 'boleto'
    | 'cartao_credito'
    | 'pix'
    | 'outro';

/**
 * Espelha o PaymentLink real do backend (model Prisma "PaymentLink", tabela
 * payment_links). Não existe customerId/debtorId direto neste registro — para
 * saber o cliente, resolva via negotiation.customerId (a negociação
 * referenciada por negotiationId). paymentPlanInstallmentId existe no shape
 * mas hoje nunca é preenchido (sem funcionalidade de plano de pagamento por
 * trás), então na prática sempre vem null/undefined.
 */
export interface PaymentLink {
    id: string;
    negotiationId: string;
    paymentPlanInstallmentId?: string | null;
    nome: string | null;
    valor: number | null;
    status: PaymentStatus;
    url: string;
    paymentMethod?: string | null;
    createdById?: string | null;
    expiresAt?: string | null;
    paidAt?: string | null;
    createdAt: string;
    updatedAt?: string;
    deletedAt?: string | null;
}

/** Só relevante quando method="cartao_credito" — ver PaymentMethod.gateway. */
export type PaymentMethodGateway = 'ASAAS' | 'CIELO' | 'PAYPAL';

/**
 * Regra de cálculo da data de competência/vencimento de cada parcela pro
 * relatório do sistema financeiro (Tradestars Admin) — varia por gateway (ex.:
 * Cielo recorrente usa uma regra diferente da Asaas). Trazido do ts-payment legado.
 */
export type PaymentMethodInstallmentDateRule = 'NEXT_MONTH_MONTHLY' | 'SAME_DAY_MONTHLY' | 'NEXT_DAY';

export interface PaymentMethod {
    id: string;
    name: string;
    enabled: boolean;
    maxInstallments: number;
    minInstallmentValue: number;
    type: PaymentMethodType;
    method: string;
    /**
     * Só definido quando method="cartao_credito" — decide para qual gateway a
     * cobrança vai quando esta forma de pagamento é escolhida numa negociação
     * (CreateNegotiation.tsx). Ausente/undefined = comportamento padrão (Asaas).
     */
    gateway?: PaymentMethodGateway;
    isInstantPayment: boolean;
    exclusiveToCountry?: string;
    bankName?: string;
    bankAccount?: string;
    bankAgency?: string;
    pixKey?: string;
    /** Integração com o sistema financeiro (Tradestars Admin) — trazidos do ts-payment legado. */
    externalAccount?: string;
    externalSubCategory?: string;
    externalTypePayment?: string;
    installmentDateRule?: PaymentMethodInstallmentDateRule;
    createdBy?: string;
    createdAt: string;
    updatedAt: string;
}

export interface PaymentLinkFilters {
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
