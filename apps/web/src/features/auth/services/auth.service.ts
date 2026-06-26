import { api, setTokens, clearTokens } from '@/lib/api/client';
import { auth } from '@/lib/firebase';
import { SAMLAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult } from 'firebase/auth';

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
            return data.user;
        } catch {
            return null;
        }
    },

    samlLogin: async () => {
        const providerId = process.env.NEXT_PUBLIC_FIREBASE_SAML_PROVIDER_ID?.trim();
        if (!providerId) throw new Error('SAML provider não configurado');

        const provider = new SAMLAuthProvider(providerId);

        try {
            const result = await signInWithPopup(auth, provider);
            const token = await result.user.getIdToken();
            const data = await api.post('/auth/firebase-session', { token });
            setTokens(data.accessToken, data.refreshToken);
            return data.user;
        } catch (err: any) {
            const popupFailed = ['auth/popup-blocked', 'auth/popup-closed-by-user', 'auth/web-storage-unsupported'].includes(err?.code) || err?.message?.includes('popup');
            if (popupFailed) {
                await signInWithRedirect(auth, provider);
                return null; // página vai recarregar após redirect
            }
            throw err;
        }
    },

    logout: async () => {
        try {
            await api.post('/auth/logout', {});
        } catch {}
        clearTokens();
    },
};