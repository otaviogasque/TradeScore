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

export interface UpdateFinancialTitlePayload {
    description?: string;
    installments?: {
        id: string;
        dueDate?: string;
        amount?: number;
    }[];
}

export const financialTitlesService = {
    listByCustomer: (customerId: string) => api.get(`/financial-titles?customerId=${customerId}`),

    listDiscarded: (params?: { customerId?: string }) => {
        const query = new URLSearchParams(params as Record<string, string>).toString();
        return api.get(`/financial-titles/discarded${query ? `?${query}` : ''}`);
    },

    create: (data: CreateFinancialTitlePayload) => api.post('/financial-titles', data),

    update: (id: string, data: UpdateFinancialTitlePayload) => api.patch(`/financial-titles/${id}`, data),

    // Soft-delete (reversível — ver listDiscarded/restore abaixo).
    remove: (id: string) => api.delete(`/financial-titles/${id}`),

    restore: (id: string) => api.post(`/financial-titles/${id}/restore`, {}),
};
