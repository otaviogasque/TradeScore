import { api } from '@/lib/api/client';

export const settingsService = {
    // Configurações completas: só gestor/admin/dev (a API recusa o operador).
    getAll: (): Promise<Record<string, string>> => api.get('/settings'),

    // Teto de desconto sem aprovação — o único dado das configurações que a
    // operação precisa. Aberto a qualquer usuário autenticado.
    getDiscountLimit: (): Promise<{ maxDiscountPercent: number; maxProposedPercent?: number }> => api.get('/settings/discount-limit'),

    update: (key: string, value: string) => api.put(`/settings/${key}`, { value }),

    bulkUpdate: (settings: Record<string, string>) => api.put('/settings', { settings }),
};
