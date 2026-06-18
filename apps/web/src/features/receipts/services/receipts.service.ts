import { api } from '@/lib/api/client';

export const receiptsService = {
    list: (params?: { negotiationId?: string; status?: string }) => {
        const query = new URLSearchParams(params as any).toString();
        return api.get(`/receipts${query ? `?${query}` : ''}`);
    },

    create: (data: { negotiationId: string; fileUrl: string; fileName: string }) =>
        api.post('/receipts', data),

    updateStatus: (id: string, status: string) =>
        api.patch(`/receipts/${id}/status`, { status }),
};
