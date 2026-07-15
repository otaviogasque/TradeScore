/**
 * Charge é um modelo de primeira classe, espelhando o Charge do módulo
 * billing do backend (Epic 6) — não é uma variação do PaymentLink legado
 * (payment.types.ts). O "link" de uma cobrança é só uma consequência do
 * método (PIX não tem link, boleto tem link+linha digitável, cartão tem
 * link de checkout), nunca um campo genérico único.
 */
export type ChargeStatus =
    | 'PENDING'
    | 'PROCESSING'
    | 'CONFIRMED'
    | 'FAILED'
    | 'EXPIRED'
    | 'CANCELLED'
    | 'REFUNDED';

export type ChargeMethod = 'PIX' | 'BOLETO' | 'CREDIT_CARD' | 'DEBIT_CARD';

export type ChargeGateway = 'ASAAS' | 'MERCADO_PAGO' | 'MANUAL' | 'CIELO';

export interface Charge {
    id: string;
    paymentId: string;
    /** Anexado no client a partir do Payment pai — não existe na linha Charge do backend. */
    negotiationId: string;
    status: ChargeStatus;
    method: ChargeMethod;
    gateway: ChargeGateway;
    amount: number;
    dueDate: string;
    externalChargeId?: string | null;
    pixCopyPaste?: string | null;
    pixQrCode?: string | null;
    boletoUrl?: string | null;
    checkoutUrl?: string | null;
    metadata?: { description?: string; identificationField?: string } | null;
    createdAt: string;
}

/** Item de configuração enviado para gerar as cobranças de uma negociação (forma de pagamento). */
export interface NegotiationChargePlanItem {
    method: ChargeMethod;
    totalValue: number;
    installments: number;
    firstDueDate: string;
    /**
     * Opcional — só relevante quando method=CREDIT_CARD. Ausente/ASAAS preserva o
     * comportamento padrão (cobrança direta via Asaas). CIELO cria a cobrança
     * PENDING, sem dado de cartão — o cliente final preenche depois pelo link
     * público do checkout (CieloCardPaymentForm), não suporta installments > 1
     * ainda nesse fluxo em lote.
     */
    gateway?: ChargeGateway;
}

/**
 * Cobrança de cartão via Cielo assistida pelo operador (dado do cartão já em
 * mãos, ex.: cliente por telefone) — POST /billing/charges/cielo/card, caminho
 * paralelo e imediato, diferente do fluxo pendente via NegotiationChargePlanItem
 * acima. Os dados do cartão vão direto para a Cielo; o TradeScore não os armazena.
 */
export const CIELO_CARD_BRANDS = [
    'Visa', 'Master', 'Amex', 'Elo', 'Aura', 'JCB', 'Diners', 'Discover', 'Hipercard',
] as const;

export type CieloCardBrand = (typeof CIELO_CARD_BRANDS)[number];

export interface CreateCieloCardChargeInput {
    negotiationId: string;
    amount: number;
    installments?: number;
    description?: string;
    card: {
        number: string;
        holder: string;
        expirationDate: string;
        securityCode: string;
        brand: CieloCardBrand;
    };
}
