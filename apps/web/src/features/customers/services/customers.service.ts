import { api } from '@/lib/api/client';

export const customersService = {
    // light: true evita o join com financeiro (financialTitles/installments) —
    // só id/name/email/phone/cpfCnpj. Usar sempre que a tela só precisa
    // exibir/buscar por nome, não do status de inadimplência/valor em aberto
    // (esses dois exigem a versão pesada — ver ListCustomersUseCase).
    list: async (params?: { status?: string; search?: string; page?: number; limit?: number; all?: boolean; light?: boolean }): Promise<any[]> => {
        const entries = Object.entries(params ?? {}).filter(([, v]) => v !== undefined) as [string, string | number][];
        const query = new URLSearchParams(entries.map(([k, v]) => [k, String(v)])).toString();
        const res = await api.get(`/customers${query ? `?${query}` : ''}`);
        // API retorna { data, total, page, limit, totalPages } — extrai o array
        return Array.isArray(res) ? res : (res?.data ?? []);
    },

    get: (id: string) => api.get(`/customers/${id}`),

    create: (data: any) => api.post('/customers', data),

    update: (id: string, data: any) => api.put(`/customers/${id}`, data),

    remove: (id: string) => api.delete(`/customers/${id}`),

    // Blacklist — rota própria (não é campo do update): o motivo é obrigatório e
    // quem marcou vem do token, não do corpo. Ambas devolvem o cliente atualizado
    // no formato do GET, então a tela não precisa recarregar.
    addToBlacklist: (id: string, reason: string) => api.post(`/customers/${id}/blacklist`, { reason }),

    removeFromBlacklist: (id: string) => api.delete(`/customers/${id}/blacklist`),

    listNotes: (id: string) => api.get(`/customers/${id}/notes`),

    createNote: (id: string, content: string) => api.post(`/customers/${id}/notes`, { content }),

    deleteNote: (customerId: string, noteId: string) => api.delete(`/customers/${customerId}/notes/${noteId}`),

    importCSV: (file: File) => {
        const form = new FormData();
        form.append('file', file);
        return api.postMultipart('/customers/import', form);
    },
};
