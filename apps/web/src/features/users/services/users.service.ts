import { api } from '@/lib/api/client';

export const usersService = {
    list: (page = 1, limit = 25) => api.get(`/users?page=${page}&limit=${limit}`),

    listAll: async (): Promise<any[]> => {
        const res = await api.get('/users?page=1&limit=100');
        return Array.isArray(res) ? res : (res?.data ?? []);
    },

    create: (data: any) => api.post('/users', data),

    update: (id: string, data: any) => api.put(`/users/${id}`, data),
};