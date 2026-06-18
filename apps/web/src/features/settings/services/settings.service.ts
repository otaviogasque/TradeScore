import { api } from '@/lib/api/client';

export const settingsService = {
    getAll: (): Promise<Record<string, string>> => api.get('/settings'),

    update: (key: string, value: string) => api.put(`/settings/${key}`, { value }),

    bulkUpdate: (settings: Record<string, string>) => api.put('/settings', { settings }),
};
