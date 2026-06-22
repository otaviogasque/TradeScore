import { api, setTokens, clearTokens } from '@/lib/api/client';

export const authService = {
    login: async (email: string, password: string) => {
        try {
            const data = await api.post('/auth/login', { email, password });
            setTokens(data.accessToken, data.refreshToken);
            return data.user;
        } catch {
            throw new Error('Email ou senha inválidos');
        }
    },

    logout: async () => {
        try {
            await api.post('/auth/logout', {});
        } catch {}
        clearTokens();
    },
};