import { api } from '@/lib/api/client';
import { AdvancePreview, Charge, NegotiationChargePlanItem, NegotiationChargePlanRecord } from '../types/charge.types';
import { PaymentLink } from '../types/payment.types';

interface CreateGatewayChargeInput {
    negotiationId: string;
    amount: number;
    dueDate: string;
    description?: string;
}

interface CheckoutLinkResponse {
    url: string;
    expiresAt: string;
}

interface CustomerPaymentsOverviewResponse {
    links: PaymentLink[];
    charges: Charge[];
    chargePlans: NegotiationChargePlanRecord[];
}

/**
 * Só fala com o módulo billing (Epic 6) — nomeado por método, não por
 * gateway (createPixCharge, não createAsaasPixCharge), para que Cielo/PayPal
 * entrem no futuro sem precisar mudar quem consome este service.
 */
export const billingService = {
    createPixCharge: (dto: CreateGatewayChargeInput): Promise<Charge> => api.post('/billing/charges/pix', dto),
    createBoletoCharge: (dto: CreateGatewayChargeInput): Promise<Charge> => api.post('/billing/charges/boleto', dto),
    createCardCharge: (dto: CreateGatewayChargeInput): Promise<Charge> => api.post('/billing/charges/card', dto),

    refreshChargeStatus: (chargeId: string): Promise<Charge> =>
        api.post(`/billing/charges/${chargeId}/refresh`, {}),

    // Endpoint já existe desde a Epic 6 original — só não estava exposto no frontend.
    cancelCharge: (chargeId: string): Promise<Charge> =>
        api.post(`/billing/charges/${chargeId}/cancel`, {}),

    /**
     * Confirma manualmente uma cobrança gateway=MANUAL (equivalente ao "Finalizar"
     * do sistema antigo) — o backend exige que já exista um comprovante validado
     * (módulo receipts) pra esta negociação, senão recusa com 409.
     */
    confirmManualCharge: (chargeId: string): Promise<Charge> =>
        api.post(`/billing/charges/${chargeId}/confirm-manual`, {}),

    /**
     * Gera as cobranças de uma negociação a partir das formas de pagamento
     * configuradas (CreateNegotiation.tsx) — cada item vira 1+ Charges
     * (parcelamento nativo do gateway quando installments > 1).
     */
    generateNegotiationCharges: (negotiationId: string, items: NegotiationChargePlanItem[]) =>
        api.post(`/billing/negotiations/${negotiationId}/charge-plans`, { items }),

    /**
     * Lançamento da renegociação: gera os boletos futuros que aguardavam entrada
     * paga + termo OK. O backend já faz isso sozinho; o botão é a nova tentativa.
     * `blocker` vem preenchido (200) quando ainda não dá para gerar.
     */
    releaseDeferredBoletos: (
        negotiationId: string,
    ): Promise<{ blocker: string | null; results: Array<{ plan: { method: string; status: string }; error?: string }> }> =>
        api.post(`/billing/negotiations/${negotiationId}/charge-plans/release`, {}),

    /**
     * Adiantamento de parcelas: simula as N últimas parcelas pendentes com o
     * desconto de antecipação. Sem `installments`, só o máximo e se já há um
     * adiantamento aguardando pagamento.
     */
    getAdvancePreview: (negotiationId: string, installments?: number): Promise<AdvancePreview> =>
        api.get(`/billing/negotiations/${negotiationId}/advance${installments ? `?installments=${installments}` : ''}`),

    /**
     * Gera a cobrança do adiantamento. As parcelas cobertas só são canceladas
     * quando ela for paga — até lá continuam valendo.
     */
    createAdvance: (
        negotiationId: string,
        input: { installments: number; method: 'PIX' | 'BOLETO'; dueDate: string },
    ): Promise<Charge> => api.post(`/billing/negotiations/${negotiationId}/advance`, input),

    /**
     * Link público (apps/checkout) para o cliente final concluir o pagamento de UMA
     * cobrança específica — um link por forma de pagamento, nunca um link geral
     * cobrindo todas as cobranças da negociação. Nunca cria/altera nada, só lê.
     */
    getCheckoutLink: (chargeId: string): Promise<CheckoutLinkResponse> =>
        api.get(`/billing/charges/${chargeId}/checkout-link`),

    /**
     * Links + charges (com histórico) + charge-plans de TODAS as negociações
     * de um cliente, numa única requisição — substitui o padrão antigo de
     * 1 chamada por negociação (+ 1 chamada por Payment dentro dela), que
     * virava 60-100+ requisições pra um cliente com muitas negociações
     * (ver PaymentLinks.tsx, que agrupa esse retorno por negotiationId).
     */
    getCustomerPaymentsOverview: (customerId: string): Promise<CustomerPaymentsOverviewResponse> =>
        api.get(`/billing/payments/overview?customerId=${customerId}`),
};
