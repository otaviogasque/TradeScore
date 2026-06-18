import { api, setTokens, clearTokens } from '@/lib/api/client';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api';

export const authService = {
    login: async (email: string, password: string) => {
        const response = await fetch(`${API_URL}/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password }),
        });

        if (!response.ok) throw new Error('Email ou senha inválidos');

        const data = await response.json();
        setTokens(data.accessToken, data.refreshToken);
        return data.user;
    },

    logout: async () => {
        try {
            await api.post('/auth/logout', {});
        } catch {}
        clearTokens();
    },
};