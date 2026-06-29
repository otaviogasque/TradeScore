import { api, setTokens, clearTokens } from '@/lib/api/client';
import { setCurrentUser } from '@/lib/utils/storage';
import { auth } from '@/lib/firebase';
import { SAMLAuthProvider, signInWithRedirect, getRedirectResult } from 'firebase/auth';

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

    checkRedirectResult: async () => {
        try {
            const result = await getRedirectResult(auth);
            if (!result) return null;
            const token = await result.user.getIdToken();
            const data = await api.post('/auth/firebase-session', { token });
            setTokens(data.accessToken, data.refreshToken);
            setCurrentUser(data.user);
            sessionStorage.removeItem('sso_error');
            return data.user;
        } catch (err: any) {
            const msg = err?.code ?? err?.message ?? 'erro desconhecido';
            sessionStorage.setItem('sso_error', msg);
            return null;
        }
    },

    samlLogin: async () => {
        const providerId = process.env.NEXT_PUBLIC_FIREBASE_SAML_PROVIDER_ID?.trim();
        if (!providerId) throw new Error('SAML provider não configurado');

        const provider = new SAMLAuthProvider(providerId);
        await signInWithRedirect(auth, provider);
        return null; // página vai recarregar após o redirect do Firebase
    },

    logout: async () => {
        try {
            await api.post('/auth/logout', {});
        } catch {}
        clearTokens();
    },
};