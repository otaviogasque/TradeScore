import { api } from '@/lib/api/client';

export const debtorsService = {
    list: (params?: { status?: string; search?: string }) => {
        const query = new URLSearchParams(params as any).toString();
        return api.get(`/debtors${query ? `?${query}` : ''}`);
    },

    get: (id: string) => api.get(`/debtors/${id}`),

    create: (data: any) => api.post('/debtors', data),

    update: (id: string, data: any) => api.put(`/debtors/${id}`, data),

    remove: (id: string) => api.delete(`/debtors/${id}`),
};