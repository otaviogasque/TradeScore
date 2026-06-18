import { api } from '@/lib/api/client';

export const usersService = {
    list: () => api.get('/users'),

    create: (data: any) => api.post('/users', data),

    update: (id: string, data: any) => api.put(`/users/${id}`, data),
};