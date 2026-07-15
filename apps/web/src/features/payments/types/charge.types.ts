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

export type NegotiationChargePlanStatus = 'PENDING' | 'GENERATED' | 'SKIPPED' | 'FAILED';

/**
 * Registro de TODO item configurado numa negociação (mesmo os "manuais", que nunca
 * geram Charge — ficam SKIPPED). Só leitura, usado pra tela de gerenciamento mostrar
 * até o que não tem cobrança/link automático, já que a lista de Charges (acima)
 * nunca teria como saber que essas formas de pagamento existem.
 */
export interface NegotiationChargePlanRecord {
    id: string;
    method: ChargeMethod;
    totalValue: number;
    installments: number;
    firstDueDate: string;
    status: NegotiationChargePlanStatus;
}
