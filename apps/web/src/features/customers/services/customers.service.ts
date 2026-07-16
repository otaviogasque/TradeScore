import { api } from '@/lib/api/client';

export const customersService = {
    list: async (params?: { status?: string; search?: string; page?: number; limit?: number; all?: boolean }): Promise<any[]> => {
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

    listNotes: (id: string) => api.get(`/customers/${id}/notes`),

    createNote: (id: string, content: string) => api.post(`/customers/${id}/notes`, { content }),

    deleteNote: (customerId: string, noteId: string) => api.delete(`/customers/${customerId}/notes/${noteId}`),

    importCSV: (file: File) => {
        const form = new FormData();
        form.append('file', file);
        return api.postMultipart('/customers/import', form);
    },
};
