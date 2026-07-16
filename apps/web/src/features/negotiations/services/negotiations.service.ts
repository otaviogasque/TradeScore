import { api } from '@/lib/api/client';

export const negotiationsService = {
    list: (params?: { customerId?: string; status?: string }) => {
        const query = new URLSearchParams(params as any).toString();
        return api.get(`/negotiations${query ? `?${query}` : ''}`);
    },

    get: (id: string) => api.get(`/negotiations/${id}`),

    create: (data: any) => api.post('/negotiations', data),

    update: (id: string, data: any) => api.put(`/negotiations/${id}`, data),

    archive: (id: string) => api.put(`/negotiations/${id}/archive`, {}),

    checkLock: (customerId: string): Promise<{ lockedById: string | null; lockedByName: string | null }> =>
        api.get(`/negotiations/lock?customerId=${customerId}`),

    listNotes: (negotiationId: string) =>
        api.get(`/negotiations/${negotiationId}/notes`),

    createNote: (negotiationId: string, content: string) =>
        api.post(`/negotiations/${negotiationId}/notes`, { content }),

    deleteNote: (negotiationId: string, noteId: string) =>
        api.delete(`/negotiations/${negotiationId}/notes/${noteId}`),
};