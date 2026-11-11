import { api, clearTokens } from '@/lib/api/client';

export const authService = {
    // ─── Firebase SAML ────────────────────────────────────────────────────────
    // Envia o idToken do Firebase ao backend, que cria o cookie 'session' HTTP-Only de 24h.
    sessionLogin: async (idToken: string) => {
        const data = await api.post('/auth/session-login', { idToken });
        return data.user;
    },

    // ─── Logout ───────────────────────────────────────────────────────────────
    logout: async () => {
        try { await api.post('/auth/logout', {}); } catch {}
        clearTokens();
    },
};
