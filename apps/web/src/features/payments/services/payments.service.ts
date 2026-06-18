import { api } from '@/lib/api/client';

export const paymentsService = {
    list: (params?: { debtorId?: string; negotiationId?: string; status?: string }) => {
        const query = new URLSearchParams(params as any).toString();
        return api.get(`/payments${query ? `?${query}` : ''}`);
    },

    create: (data: any) => api.post('/payments', data),

    update: (id: string, data: any) => api.put(`/payments/${id}`, data),
};