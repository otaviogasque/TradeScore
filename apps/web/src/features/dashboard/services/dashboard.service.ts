import { api } from '@/lib/api/client';

export const dashboardService = {
    getDebtors: () => api.get('/debtors'),
    getNegotiations: () => api.get('/negotiations'),
};
