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

export type ChargeMethod = 'PIX' | 'BOLETO' | 'CREDIT_CARD' | 'DEBIT_CARD' | 'BANK_TRANSFER' | 'OTHER';

export type ChargeGateway = 'ASAAS' | 'MERCADO_PAGO' | 'MANUAL' | 'CIELO' | 'PAYPAL';

/**
 * Moeda da cobrança — ver NegotiationChargePlanItem.currency. PayPal aceita
 * BRL/USD/EUR/GBP; AOA (kwanza) só nas formas manuais internacionais (Bic Angola).
 */
export type PaypalCurrency = 'BRL' | 'USD' | 'EUR' | 'GBP' | 'AOA';

export interface Charge {
    id: string;
    paymentId: string;
    /** Anexado no client a partir do Payment pai — não existe na linha Charge do backend. */
    negotiationId: string;
    status: ChargeStatus;
    method: ChargeMethod;
    gateway: ChargeGateway;
    /** Na moeda do Payment pai (currency) — em PayPal estrangeiro, NÃO é real. */
    amount: number;
    /** Anexados no overview a partir do Payment pai (ver GetCustomerPaymentsOverviewUseCase). */
    currency?: string;
    /** Parte em R$ da cobrança quando currency != BRL; nulo em reais. */
    amountBrl?: number | null;
    dueDate: string;
    /** Item da negociação que gerou a cobrança — diz se ela é a entrada. */
    negotiationChargePlanId?: string | null;
    externalChargeId?: string | null;
    pixCopyPaste?: string | null;
    pixQrCode?: string | null;
    boletoUrl?: string | null;
    checkoutUrl?: string | null;
    /**
     * cycleIndex/totalCycles só existem em cobranças recorrentes (PayPal Subscriptions
     * ou Cielo recorrente — ver CreateCieloRecurringChargeUseCase); cardToken (Cielo)
     * nunca é exposto pelo backend (redactChargeMetadata), não faz parte deste tipo.
     * manual só existe em Cielo recorrente MANUAL (gateway continua CIELO, mas exige
     * comprovante + confirmação manual, igual a gateway=MANUAL — ver
     * ConfirmManualChargeUseCase/isManuallyConfirmableCharge).
     */
    metadata?: {
        description?: string;
        identificationField?: string;
        cycleIndex?: number;
        totalCycles?: number;
        manual?: boolean;
        /** Cobrança de adiantamento de parcelas (ver AdvanceInstallmentsPanel). */
        advance?: { chargeIds: string[]; faceValueBrl: number; discountBrl: number; discountPercent: number };
        /** Parcela cancelada porque um adiantamento pago a cobriu (id do adiantamento). */
        advancedBy?: string;
    } | null;
    createdAt: string;
}

/** GET /billing/negotiations/:id/advance — simulação do adiantamento de parcelas. */
export interface AdvancePreview {
    discountPercent: number;
    maxInstallments: number;
    remainingBalance: number | null;
    pendingAdvance: { chargeId: string; amount: number; dueDate: string } | null;
    charges: Array<{ id: string; method: ChargeMethod; gateway: string; dueDate: string; amountBrl: number }>;
    quote: { faceValueBrl: number; discountPercent: number; discountBrl: number; amountBrl: number } | null;
}

/** Item de configuração enviado para gerar as cobranças de uma negociação (forma de pagamento). */
export interface NegotiationChargePlanItem {
    method: ChargeMethod;
    totalValue: number;
    installments: number;
    firstDueDate: string;
    /**
     * Linha criada pelo botão "+ Entrada". A entrada é cobrada na hora; os boletos
     * que não são entrada esperam a entrada paga e o termo de renegociação OK.
     */
    isDownPayment?: boolean;
    /**
     * Opcional — só relevante quando method=CREDIT_CARD. Ausente/ASAAS preserva o
     * comportamento padrão (cobrança direta via Asaas). CIELO cria a cobrança
     * PENDING, sem dado de cartão — o cliente final preenche depois pelo link
     * público do checkout (CieloCardPaymentForm). PAYPAL: à vista (installments=1)
     * gera uma order com link de aprovação hospedado pelo PayPal; parcelado
     * (installments>1) vira uma assinatura mensal (Subscriptions) — o cliente
     * aprova uma vez e o PayPal cobra sozinho todo mês, sem link novo por parcela.
     */
    gateway?: ChargeGateway;
    /**
     * Só relevante quando method=CREDIT_CARD + gateway=CIELO. false/ausente = parcelado
     * (uma única transação, a Cielo/bandeira divide em installments vezes). true = N
     * cobranças reais, uma por ciclo mensal, cobradas automaticamente via cartão
     * tokenizado no 1º ciclo (ver CreateCieloRecurringChargeUseCase).
     */
    recurring?: boolean;
    /**
     * Só relevante quando method=CREDIT_CARD + gateway=CIELO + recurring=true.
     * false/ausente = recorrente automático (cartão tokenizado no 1º ciclo, cobrado
     * sozinho pelo scheduler). true = recorrente manual — mesmas N cobranças mensais,
     * mas sem link/tokenização; cada ciclo exige comprovante validado e confirmação
     * manual do operador, como gateway=MANUAL (ver ConfirmManualChargeUseCase).
     */
    manual?: boolean;
    /**
     * Só relevante quando method=CREDIT_CARD + gateway=PAYPAL. Ausente/BRL preserva
     * o comportamento padrão — não há conversão automática, o valor de totalValue
     * é enviado ao PayPal já na moeda escolhida.
     */
    currency?: PaypalCurrency;
    /**
     * Valor em R$ do item quando currency != BRL. O link sai na moeda (totalValue
     * convertido); este é o valor que abate da negociação quando o pagamento entra.
     */
    totalValueBrl?: number;
}

// AWAITING_RELEASE: boleto futuro guardado até a entrada estar paga e o termo de
// renegociação OK — aí o backend gera sozinho (ReleaseDeferredBoletosService).
export type NegotiationChargePlanStatus = 'PENDING' | 'GENERATED' | 'SKIPPED' | 'FAILED' | 'AWAITING_RELEASE';

/**
 * Registro de TODO item configurado numa negociação. As formas "manuais" também
 * viram Charge normalmente hoje (gateway=MANUAL — aparecem na lista de Charges,
 * não aqui). Só ficam SKIPPED os métodos sem nenhum gateway automático nem
 * confirmação manual aplicável (config inconsistente no catálogo). Só leitura,
 * usado pra tela de gerenciamento mostrar até o que teve a tentativa pulada/falhou.
 */
export interface NegotiationChargePlanRecord {
    id: string;
    negotiationId: string;
    method: ChargeMethod;
    /** Na moeda do plano (currency). */
    totalValue: number;
    currency?: string;
    totalValueBrl?: number | null;
    installments: number;
    firstDueDate: string;
    status: NegotiationChargePlanStatus;
    isDownPayment?: boolean;
}
