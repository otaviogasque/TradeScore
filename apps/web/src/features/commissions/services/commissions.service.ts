import { api } from '@/lib/api/client';
import { CommissionConfig } from '@/features/commissions/types';

export const commissionsService = {
    list: (params?: { startDate?: string; endDate?: string; userId?: string }) => {
        const query = new URLSearchParams(params as any).toString();
        return api.get(`/commissions${query ? `?${query}` : ''}`);
    },

    getConfig: (): Promise<CommissionConfig> => api.get('/commissions/config'),

    saveConfig: (config: Pick<CommissionConfig, 'tiers' | 'partnerUserId' | 'negotiatorShare'>): Promise<CommissionConfig> =>
        api.put('/commissions/config', config),
};
