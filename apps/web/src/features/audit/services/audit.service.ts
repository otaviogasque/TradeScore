import { api } from '@/lib/api/client';

export interface AuditStats {
    totalCount: number;
    distinctUsers: number;
    modules: string[];
    actions: string[];
}

export const auditService = {
    // Desembrulha `.data` — a API agora pagina e retorna
    // { data, total, page, limit, totalPages }. Mantido retornando array pra
    // consumidores que só querem a lista.
    list: async (params?: { userId?: string; module?: string }): Promise<any[]> => {
        const query = new URLSearchParams(params as any).toString();
        const res = await api.get(`/audit${query ? `?${query}` : ''}`);
        return Array.isArray(res) ? res : (res?.data ?? []);
    },

    // Envelope completo pra tela principal, que pagina/filtra no servidor.
    // `module` aqui pode ser vários valores separados por vírgula (a tela
    // expande um módulo normalizado pros seus valores crus/legados).
    listPaged: (params: {
        page: number;
        limit: number;
        search?: string;
        module?: string;
        action?: string;
        startDate?: string;
        endDate?: string;
    }) => {
        const clean = Object.fromEntries(
            Object.entries(params).filter(([, v]) => v !== undefined && v !== ''),
        );
        const query = new URLSearchParams(clean as any).toString();
        return api.get(`/audit?${query}`);
    },

    stats: (): Promise<AuditStats> => api.get('/audit/stats'),

    create: (data: any) => api.post('/audit', data),
};