import { api } from '@/lib/api/client';

export const auditService = {
    list: (params?: { userId?: string; module?: string }) => {
        const query = new URLSearchParams(params as any).toString();
        return api.get(`/audit${query ? `?${query}` : ''}`);
    },

    create: (data: any) => api.post('/audit', data),
};