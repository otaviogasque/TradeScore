import { api, clearTokens } from '@/lib/api/client';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://trade-score-api.vercel.app/api';

export const authService = {
    // ─── Email + senha ────────────────────────────────────────────────────────
    // Backend valida credenciais e define cookies HTTP-Only (access_token + refresh_token).
    // O cliente recebe apenas o objeto user — nenhum token é manipulado no frontend.
    login: async (email: string, password: string) => {
        try {
            const data = await api.post('/auth/login', { email, password });
            return data.user;
        } catch {
            throw new Error('Email ou senha inválidos');
        }
    },

    // ─── Firebase Session Cookie (SSO Google/SAML) ────────────────────────────
    // Backend valida o idToken, cria o cookie 'session' HTTP-Only de 24h e retorna { user }.
    sessionLogin: async (idToken: string) => {
        const data = await api.post('/auth/session-login', { idToken });
        return data.user;
    },

    // ─── Logout ───────────────────────────────────────────────────────────────
    // Backend limpa todos os cookies (access_token, refresh_token, session).
    // clearTokens() remove apenas o estado local (currentUser no localStorage).
    logout: async () => {
        try { await api.post('/auth/logout', {}); } catch {}
        clearTokens();
    },

    // ─── SAML direto (fallback sem Firebase SSO) ──────────────────────────────
    samlLogin: () => {
        window.location.href = `${API_URL}/auth/saml/login`;
    },
};
