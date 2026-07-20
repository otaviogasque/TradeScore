import { api } from '@/lib/api/client';

export interface CreateFinancialTitlePayload {
    customerId: string;
    description?: string;
    totalInstallments: number;
    totalAmount?: number;
    installments: {
        sequenceNumber: number;
        dueDate: string;
        amount: number;
    }[];
}

export const financialTitlesService = {
    listByCustomer: (customerId: string) => api.get(`/financial-titles?customerId=${customerId}`),

    create: (data: CreateFinancialTitlePayload) => api.post('/financial-titles', data),
};
