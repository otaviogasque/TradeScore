import { api } from '@/lib/api/client';

export const commissionsService = {
    list: (params?: { startDate?: string; endDate?: string; userId?: string }) => {
        const query = new URLSearchParams(params as any).toString();
        return api.get(`/commissions${query ? `?${query}` : ''}`);
    },

    listRules: () => api.get('/commissions/rules'),

    upsertRule: (paymentMethod: string, percentage: number) =>
        api.put('/commissions/rules', { paymentMethod, percentage }),
};
