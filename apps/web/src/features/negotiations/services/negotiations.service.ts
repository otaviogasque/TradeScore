import { api } from '@/lib/api/client';

export const negotiationsService = {
    list: (params?: { debtorId?: string; status?: string }) => {
        const query = new URLSearchParams(params as any).toString();
        return api.get(`/negotiations${query ? `?${query}` : ''}`);
    },

    get: (id: string) => api.get(`/negotiations/${id}`),

    create: (data: any) => api.post('/negotiations', data),

    update: (id: string, data: any) => api.put(`/negotiations/${id}`, data),

    checkLock: (debtorId: string): Promise<{ lockedById: string | null; lockedByName: string | null }> =>
        api.get(`/negotiations/lock?debtorId=${debtorId}`),
};