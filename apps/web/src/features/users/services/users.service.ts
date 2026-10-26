import { api } from '@/lib/api/client';

/** Resposta de POST /users/sync-rh (SyncRhUsersUseCase). */
export interface SyncRhResult {
    criados: number;
    atualizados: number;
    desativados: number;
    semAcesso: number;
}

export const usersService = {
    list: (page = 1, limit = 25, search?: string) => {
        const params = new URLSearchParams({ page: String(page), limit: String(limit) });
        if (search?.trim()) params.set('search', search.trim());
        return api.get(`/users?${params.toString()}`);
    },

    /**
     * Busca TODOS os usuários, paginando até acabar.
     *
     * A API limita `limit` a 100 em silêncio (`Math.min(100, ...)` em
     * users.controller.ts): pedir 1000 devolve 100 e nada na resposta avisa que
     * faltou gente. Em 22/09/2026 isso escondia 8 dos 108 usuários — entre eles
     * três DEVs e um gerente, que simplesmente não existiam na tela de Usuários
     * e por isso ninguém percebeu. Paginar até somar `total` é imune ao teto,
     * qualquer que seja ele.
     */
    listAll: async (search?: string): Promise<any[]> => {
        const PAGINA = 100;
        const acumulado: any[] = [];
        let pagina = 1;
        let total = Infinity;

        while (acumulado.length < total) {
            const res: any = await usersService.list(pagina, PAGINA, search);
            const lote: any[] = Array.isArray(res) ? res : (res?.data ?? []);
            acumulado.push(...lote);

            // Resposta sem envelope (array cru) não tem como informar o total:
            // o que veio é tudo o que há.
            total = Array.isArray(res) ? acumulado.length : (res?.total ?? acumulado.length);

            // Lote vazio encerra mesmo que a conta não feche — evita laço
            // infinito se `total` vier inconsistente com o que a API devolve.
            if (lote.length === 0) break;
            pagina++;
        }

        return acumulado;
    },

    // Contas nascem no login via Google/SAML ou pela sincronização com o RH
    // (syncRh abaixo e o cron diário) — não existe criação manual de usuário aqui.
    update: (id: string, data: any) => api.put(`/users/${id}`, data),

    // Só ADMIN/DEV (backend rejeita os demais). `desativar` também desativa quem
    // perdeu acesso no RH — o cron diário nunca faz isso.
    syncRh: (desativar = false): Promise<SyncRhResult> =>
        api.post(`/users/sync-rh${desativar ? '?desativar=true' : ''}`, {}),

    // Só DEV/ADMIN conseguem chamar isso de verdade (backend rejeita qualquer
    // outro papel com 403) — ver PermissionKey em user.types.ts pelas 6 chaves válidas.
    updatePermissions: (id: string, permissions: Partial<Record<string, boolean>>) =>
        api.put(`/users/${id}/permissions`, permissions),
};