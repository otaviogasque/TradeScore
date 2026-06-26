import { api, setTokens, clearTokens } from '@/lib/api/client';
import { getFirebaseAuth } from '@/lib/firebase';
import { SAMLAuthProvider, signInWithPopup } from 'firebase/auth';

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

    samlLogin: async () => {
        const providerId = process.env.NEXT_PUBLIC_FIREBASE_SAML_PROVIDER_ID;
        if (!providerId) throw new Error('SAML provider não configurado');

        const provider = new SAMLAuthProvider(providerId);
        const result = await signInWithPopup(getFirebaseAuth(), provider);
        const token = await result.user.getIdToken();

        const data = await api.post('/auth/firebase-session', { token });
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