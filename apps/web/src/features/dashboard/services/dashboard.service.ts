import { api } from '@/lib/api';

export const dashboardService = {
    getDebtors: () => api.get('/debtors'),
    getNegotiations: () => api.get('/negotiations'),
};
