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

    update: (id: string, data: any) => api.put(`/payments/${id}`, data),
};