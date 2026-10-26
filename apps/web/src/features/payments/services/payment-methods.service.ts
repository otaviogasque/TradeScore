import { api } from '@/lib/api/client';

export const paymentMethodsService = {
    list: (onlyEnabled?: boolean) =>
        api.get(`/payment-methods${onlyEnabled ? '?enabled=true' : ''}`),

    create: (data: {
        name: string;
        type: string;
        method: string;
        gateway?: string;
        enabled?: boolean;
        isInstantPayment?: boolean;
        maxInstallments?: number;
        minInstallmentValue?: number;
        exclusiveToCountry?: string;
        bankName?: string;
        bankAccount?: string;
        bankAgency?: string;
        pixKey?: string;
        externalAccount?: string;
        externalSubCategory?: string;
        externalTypePayment?: string;
        installmentDateRule?: string;
    }) => api.post('/payment-methods', data),

    update: (id: string, data: Partial<{
        name: string;
        type: string;
        method: string;
        gateway: string;
        enabled: boolean;
        isInstantPayment: boolean;
        maxInstallments: number;
        minInstallmentValue: number;
        exclusiveToCountry: string;
        bankName: string;
        bankAccount: string;
        bankAgency: string;
        pixKey: string;
        externalAccount: string;
        externalSubCategory: string;
        externalTypePayment: string;
        installmentDateRule: string;
    }>) => api.put(`/payment-methods/${id}`, data),

    remove: (id: string) => api.delete(`/payment-methods/${id}`),

    // Só o líder da Cobrança (a API recusa os demais e registra nos Logs).
    updateBankDetails: (id: string, data: { bankName?: string; bankAgency?: string; bankAccount?: string; pixKey?: string }) =>
        api.patch(`/payment-methods/${id}/bank-details`, data),
};
