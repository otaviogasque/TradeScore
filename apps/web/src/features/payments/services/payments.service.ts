import { api } from '@/lib/api/client';

export const paymentsService = {
    list: (params?: { negotiationId?: string; status?: string }) => {
        const query = new URLSearchParams(params as any).toString();
        return api.get(`/payments${query ? `?${query}` : ''}`);
    },

    // POST /payments (rota "crua") tem um bug conhecido no backend: grava um
    // campo `link` que não bate com a coluna real (`url`) — não confiável.
    // Geração de link passa sempre por /payments/generate-link.
    create: (data: {
        negotiationId: string;
        paymentPlanInstallmentId?: string;
        nome?: string;
        url?: string;
        valor: number;
        paymentMethod?: string;
        expiresAt?: string;
        expirationDays?: number;
    }) => api.post('/payments/generate-link', data),

    // Só confirma o pagamento do link — a API recusa qualquer outro campo e
    // exige comprovante validado na negociação.
    update: (id: string, data: { status: 'pago' }) => api.put(`/payments/${id}`, data),
};