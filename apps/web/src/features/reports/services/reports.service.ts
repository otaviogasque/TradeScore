import { api } from '@/lib/api/client';

export const reportsService = {
    getSummary: () => api.get('/reports/summary'),

    getDebtorsByStatus: () => api.get('/reports/debtors-by-status'),

    getNegotiationsByStatus: () => api.get('/reports/negotiations-by-status'),

    getNegotiationsByPeriod: (startDate: string, endDate: string) =>
        api.get(`/reports/negotiations-by-period?startDate=${startDate}&endDate=${endDate}`),

    getBiConfig: (): Promise<{ url: string; embedType: 'iframe' | 'link' }> => api.get('/reports/bi-config'),
};
