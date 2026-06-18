import { api } from '@/lib/api/client';

export const notificationsService = {
    list: (unread?: boolean) =>
        api.get(`/notifications${unread ? '?unread=true' : ''}`),

    markAsRead: (id: string) => api.patch(`/notifications/${id}/read`),

    markAllAsRead: () => api.patch('/notifications/read-all'),

    create: (data: { userId: string; type: string; title: string; message: string }) =>
        api.post('/notifications', data),
};
