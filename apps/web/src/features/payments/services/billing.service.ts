import { api } from '@/lib/api/client';
import { Charge } from '../types/charge.types';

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

    /**
     * Não existe endpoint "listar charges por negociação" no backend — todo
     * Payment já carrega negotiationId, então: lista os Payments da
     * negociação e junta as Charges do histórico de cada um. Único lugar que
     * compõe essas duas chamadas; se Cielo/PayPal entrarem, só este arquivo muda.
     */
    async listChargesForNegotiation(negotiationId: string): Promise<Charge[]> {
        const payments: BillingPaymentSummary[] = await api.get(`/billing/payments?negotiationId=${negotiationId}`);
        const histories: PaymentHistoryResponse[] = await Promise.all(
            payments.map((p) => api.get(`/billing/payments/${p.id}/history`)),
        );
        return histories.flatMap((h) => h.charges.map((c) => ({ ...c, negotiationId })));
    },
};
