import { api } from '@/lib/api/client';

export const usersService = {
    list: (page = 1, limit = 25, search?: string) => {
        const params = new URLSearchParams({ page: String(page), limit: String(limit) });
        if (search?.trim()) params.set('search', search.trim());
        return api.get(`/users?${params.toString()}`);
    },

    listAll: async (): Promise<any[]> => {
        const res = await api.get('/users?page=1&limit=100');
        return Array.isArray(res) ? res : (res?.data ?? []);
    },

    // Contas só nascem no primeiro login via Google/SAML — não existe criação
    // manual de usuário aqui.
    update: (id: string, data: any) => api.put(`/users/${id}`, data),

    // Só DEV/ADMIN conseguem chamar isso de verdade (backend rejeita qualquer
    // outro papel com 403) — ver PermissionKey em user.types.ts pelas 6 chaves válidas.
    updatePermissions: (id: string, permissions: Partial<Record<string, boolean>>) =>
        api.put(`/users/${id}/permissions`, permissions),
};