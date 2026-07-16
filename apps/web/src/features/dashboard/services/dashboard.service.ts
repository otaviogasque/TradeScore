import { api } from '@/lib/api/client';
import { DashboardStats } from '../types';

export const dashboardService = {
    // Agregado no backend (COUNT/SUM sobre toda a base) — não paginado, para
    // não repetir o bug de o dashboard só contar a primeira página de clientes.
    getStats: (managerId?: string): Promise<DashboardStats> =>
        api.get(`/dashboard/stats${managerId ? `?managerId=${managerId}` : ''}`),
};
