import { api } from '@/lib/api/client';

export const commissionsService = {
    list: (params?: { startDate?: string; endDate?: string; userId?: string }) => {
        const query = new URLSearchParams(params as any).toString();
        return api.get(`/commissions${query ? `?${query}` : ''}`);
    },

    listRules: () => api.get('/commissions/rules'),

    /**
     * Formas de pagamento que existem nos títulos financeiros, deduplicadas por
     * grafia. É contra elas que a regra de comissão é casada — não contra o catálogo
     * de formas de pagamento, que é outra coisa.
     */
    listPaymentMethodsInUse: (): Promise<string[]> => api.get('/commissions/rules/payment-methods'),

    upsertRule: (paymentMethod: string, percentage: number) =>
        api.put('/commissions/rules', { paymentMethod, percentage }),
};
