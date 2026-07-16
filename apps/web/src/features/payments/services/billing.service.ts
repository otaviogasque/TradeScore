import { api } from '@/lib/api/client';
import { Charge, NegotiationChargePlanItem, NegotiationChargePlanRecord } from '../types/charge.types';

interface CreateGatewayChargeInput {
    negotiationId: string;
    amount: number;
    dueDate: string;
    description?: string;
}

interface BillingPaymentSummary {
    id: string;
    negotiationId: string;
}

interface PaymentHistoryResponse {
    id: string;
    negotiationId: string;
    charges: Omit<Charge, 'negotiationId'>[];
}

interface CheckoutLinkResponse {
    url: string;
    expiresAt: string;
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
     * Lista TODO item configurado na negociação (inclusive os "manuais", que nunca
     * geram Charge) — complementa listChargesForNegotiation, que só enxerga o que
     * realmente virou uma cobrança de gateway.
     */
    listChargePlans: (negotiationId: string): Promise<NegotiationChargePlanRecord[]> =>
        api.get(`/billing/negotiations/${negotiationId}/charge-plans`),

    /**
     * Link público (apps/checkout) para o cliente final concluir o pagamento de UMA
     * cobrança específica — um link por forma de pagamento, nunca um link geral
     * cobrindo todas as cobranças da negociação. Nunca cria/altera nada, só lê.
     */
    getCheckoutLink: (chargeId: string): Promise<CheckoutLinkResponse> =>
        api.get(`/billing/charges/${chargeId}/checkout-link`),

    /**
     * Não existe endpoint "listar charges por negociação" no backend — todo
     * Payment já carrega negotiationId, então: lista os Payments da
     * negociação e junta as Charges do histórico de cada um. Único lugar que
     * compõe essas duas chamadas; se Cielo/PayPal entrarem, só este arquivo muda.
     */
    async listChargesForNegotiation(negotiationId: string): Promise<Charge[]> {
        // GET /billing/payments é paginado ({data, total, page, limit}), não retorna
        // um array puro — precisa desembrulhar `.data` antes de iterar.
        const { data: payments }: { data: BillingPaymentSummary[] } = await api.get(
            `/billing/payments?negotiationId=${negotiationId}`,
        );
        // allSettled, não all: se uma negociação tem 2 Payments (ex.: PIX + cartão
        // Cielo) e a chamada de UM deles falhar (timeout, blip de rede), Promise.all
        // rejeitaria o array inteiro — apagando também as charges do Payment que
        // funcionou, sem nenhum aviso (a tela simplesmente ficava vazia). Com
        // allSettled, só o Payment que falhou some; o resto continua aparecendo.
        const results = await Promise.allSettled(
            payments.map((p) => api.get(`/billing/payments/${p.id}/history`) as Promise<PaymentHistoryResponse>),
        );
        const failed = results.filter((r) => r.status === 'rejected').length;
        if (failed > 0) {
            console.error(`listChargesForNegotiation: ${failed} de ${payments.length} Payments falharam ao buscar histórico`);
        }
        return results
            .filter((r): r is PromiseFulfilledResult<PaymentHistoryResponse> => r.status === 'fulfilled')
            .flatMap((r) => r.value.charges.map((c) => ({ ...c, negotiationId })));
    },
};
