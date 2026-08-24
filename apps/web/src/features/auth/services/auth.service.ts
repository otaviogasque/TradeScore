import { api, clearTokens } from '@/lib/api/client';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://trade-score-api.vercel.app/api';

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

    // ─── SAML direto (passport-saml, fallback sem Firebase) ──────────────────
    samlLogin: () => {
        window.location.href = `${API_URL}/auth/saml/login`;
    },
};
