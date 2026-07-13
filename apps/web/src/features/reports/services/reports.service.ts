import { api } from '@/lib/api/client';
import { ReportSummary, FinancialTitlesByStatus, NegotiationsByStatus, NegotiationsByPeriod } from '../types';

export const reportsService = {
    getSummary: (): Promise<ReportSummary> => api.get('/reports/summary'),

    getFinancialTitlesByStatus: (): Promise<FinancialTitlesByStatus[]> =>
        api.get('/reports/financial-titles-by-status'),

    getNegotiationsByStatus: (): Promise<NegotiationsByStatus[]> => api.get('/reports/negotiations-by-status'),

    getNegotiationsByPeriod: (startDate: string, endDate: string): Promise<NegotiationsByPeriod[]> =>
        api.get(`/reports/negotiations-by-period?startDate=${startDate}&endDate=${endDate}`),

    getBiConfig: (): Promise<{ url: string; embedType: 'iframe' | 'link' }> => api.get('/reports/bi-config'),
};
