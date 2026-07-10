import { api } from '@/lib/api/client';

export const financialTitlesService = {
    listByCustomer: (customerId: string) => api.get(`/financial-titles?customerId=${customerId}`),
};
