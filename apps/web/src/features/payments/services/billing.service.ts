import { api } from '@/lib/api/client';
import { Charge, CreateCieloCardChargeInput, NegotiationChargePlanItem } from '../types/charge.types';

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
     * Gera as cobranças de uma negociação a partir das formas de pagamento
     * configuradas (CreateNegotiation.tsx) — cada item vira 1+ Charges
     * (parcelamento nativo do gateway quando installments > 1).
     */
    generateNegotiationCharges: (negotiationId: string, items: NegotiationChargePlanItem[]) =>
        api.post(`/billing/negotiations/${negotiationId}/charge-plans`, { items }),

    /**
     * Link público (apps/checkout) para o cliente final concluir o pagamento das
     * cobranças já configuradas nesta negociação — nunca cria/altera nada, só lê.
     */
    getCheckoutLink: (negotiationId: string): Promise<CheckoutLinkResponse> =>
        api.get(`/billing/negotiations/${negotiationId}/checkout-link`),

    /**
     * Caminho paralelo e explícito à Asaas (ver plano de arquitetura da Cielo) —
     * a Cielo recebe os dados do cartão diretamente nesta chamada, resolvendo a
     * cobrança de forma síncrona (aprovada/negada na própria resposta). Cobrança
     * assistida pelo operador (ex.: cliente lê o cartão por telefone).
     */
    createCieloCardCharge: (dto: CreateCieloCardChargeInput): Promise<Charge> =>
        api.post('/billing/charges/cielo/card', dto),

    /**
     * Cria a cobrança de cartão via Cielo SEM dado de cartão (PENDING) — igual ao
     * fluxo do cartão Asaas: o operador escolhe o método/valor, e o cliente final
     * preenche o cartão depois pelo link do checkout público.
     */
    createPendingCieloCardCharge: (dto: { negotiationId: string; amount: number; description?: string }): Promise<Charge> =>
        api.post('/billing/charges/cielo/card-link', dto),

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
        const histories: PaymentHistoryResponse[] = await Promise.all(
            payments.map((p) => api.get(`/billing/payments/${p.id}/history`)),
        );
        return histories.flatMap((h) => h.charges.map((c) => ({ ...c, negotiationId })));
    },
};
