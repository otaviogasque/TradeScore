import { api, setTokens, clearTokens } from '@/lib/api/client';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://trade-score-api.vercel.app/api';

export const authService = {
    // ─── Email + senha (JWT Bearer) ───────────────────────────────────────────
    login: async (email: string, password: string) => {
        try {
            const data = await api.post('/auth/login', { email, password });
            setTokens(data.accessToken, data.refreshToken);
            return data.user;
        } catch {
            throw new Error('Email ou senha inválidos');
        }
    },

    // ─── Firebase Session Cookie ──────────────────────────────────────────────

    // Envia o idToken obtido do Firebase Client SDK ao backend.
    // O backend valida, cria um cookie HTTP-Only de 24h e retorna { user }.
    // credentials: 'include' no client.ts garante que o cookie seja armazenado.
    sessionLogin: async (idToken: string) => {
        const data = await api.post('/auth/session-login', { idToken });
        return data.user;
    },

    // ─── Logout (limpa JWT + session cookie) ─────────────────────────────────
    logout: async () => {
        // Revoga o JWT (ignora erro se já expirado ou se o usuário é session-only)
        try { await api.post('/auth/logout', {}); } catch {}
        // Limpa o session cookie no servidor
        try { await api.post('/auth/session-logout', {}); } catch {}
        clearTokens();
    },

    // ─── SAML direto (fallback sem Firebase SSO configurado) ─────────────────
    // Redireciona o browser ao endpoint passport-saml no backend.
    // Usar apenas quando signInWithPopup (Firebase) não estiver disponível.
    samlLogin: () => {
        window.location.href = `${API_URL}/auth/saml/login`;
    },
};
