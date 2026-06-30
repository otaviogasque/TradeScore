import { api, clearTokens } from '@/lib/api/client';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://trade-score-api.vercel.app/api';

export const authService = {
    // ─── Email + senha ────────────────────────────────────────────────────────
    // Backend valida credenciais e define cookies HTTP-Only (access_token + refresh_token).
    login: async (email: string, password: string) => {
        try {
            const data = await api.post('/auth/login', { email, password });
            return data.user;
        } catch {
            throw new Error('Email ou senha inválidos');
        }
    },

    // ─── Logout ───────────────────────────────────────────────────────────────
    // Backend limpa os cookies (access_token, refresh_token).
    logout: async () => {
        try { await api.post('/auth/logout', {}); } catch {}
        clearTokens();
    },

    // ─── SAML direto (passport-saml) ─────────────────────────────────────────
    // Redireciona ao backend que inicia o fluxo com o IdP.
    samlLogin: () => {
        window.location.href = `${API_URL}/auth/saml/login`;
    },
};
