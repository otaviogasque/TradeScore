import { api } from '@/lib/api/client';

export const debtorsService = {
    list: async (params?: { status?: string; search?: string }): Promise<any[]> => {
        const query = new URLSearchParams(params as any).toString();
        const res = await api.get(`/debtors${query ? `?${query}` : ''}`);
        // API returns { data, total, page, limit, totalPages } — extract the array
        return Array.isArray(res) ? res : (res?.data ?? []);
    },

    get: (id: string) => api.get(`/debtors/${id}`),

    create: (data: any) => api.post('/debtors', data),

    update: (id: string, data: any) => api.put(`/debtors/${id}`, data),

    remove: (id: string) => api.delete(`/debtors/${id}`),

    listNotes: (id: string) => api.get(`/debtors/${id}/notes`),

    createNote: (id: string, content: string) => api.post(`/debtors/${id}/notes`, { content }),

    deleteNote: (debtorId: string, noteId: string) => api.delete(`/debtors/${debtorId}/notes/${noteId}`),

    importCSV: (file: File) => {
        const form = new FormData();
        form.append('file', file);
        return api.postMultipart('/debtors/import', form);
    },
};