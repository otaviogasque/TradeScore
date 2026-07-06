import { api } from '@/lib/api/client';

export const dashboardService = {
    getDebtors: async (): Promise<any[]> => {
        const res = await api.get('/debtors?page=1&limit=1000');
        return Array.isArray(res) ? res : (res?.data ?? []);
    },
    getNegotiations: async (): Promise<any[]> => {
        const res = await api.get('/negotiations');
        return Array.isArray(res) ? res : (res?.data ?? []);
    },
};
