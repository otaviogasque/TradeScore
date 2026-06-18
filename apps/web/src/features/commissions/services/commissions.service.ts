import { api } from '@/lib/api/client';

export const commissionsService = {
    list: (params?: { startDate?: string; endDate?: string; userId?: string }) => {
        const query = new URLSearchParams(params as any).toString();
        return api.get(`/commissions${query ? `?${query}` : ''}`);
    },

    updateRate: (userId: string, rate: number) =>
        api.put('/commissions/rate', { userId, rate }),
};
