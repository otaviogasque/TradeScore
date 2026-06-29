import { api, setTokens, clearTokens } from '@/lib/api/client';
import { setCurrentUser, getCurrentUser } from '@/lib/utils/storage';
import { auth } from '@/lib/firebase';
import { SAMLAuthProvider, signInWithRedirect, signOut, onAuthStateChanged } from 'firebase/auth';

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

    // Escuta mudanças no Firebase Auth — mais confiável que getRedirectResult.
    // Funciona com bfcache e independe de /__/firebase/init.json.
    // Retorna a função de unsubscribe para ser chamada no cleanup do useEffect.
    listenToFirebaseAuth: (onUser: (user: any) => void, onError: (msg: string) => void) => {
        return onAuthStateChanged(auth, async (firebaseUser) => {
            if (!firebaseUser) return;
            if (getCurrentUser()) return; // sessão já existe, não reprocessar

            try {
                const token = await firebaseUser.getIdToken();
                const data = await api.post('/auth/firebase-session', { token });
                setTokens(data.accessToken, data.refreshToken);
                setCurrentUser(data.user);
                sessionStorage.removeItem('sso_error');
                onUser(data.user);
            } catch (err: any) {
                const msg = err?.code ?? err?.message ?? 'erro desconhecido';
                sessionStorage.setItem('sso_error', msg);
                onError(`Erro SSO: ${msg}`);
            }
        });
    },

    samlLogin: async () => {
        const providerId = process.env.NEXT_PUBLIC_FIREBASE_SAML_PROVIDER_ID?.trim();
        if (!providerId) throw new Error('SAML provider não configurado');
        const provider = new SAMLAuthProvider(providerId);
        await signInWithRedirect(auth, provider);
        return null;
    },

    logout: async () => {
        try {
            await api.post('/auth/logout', {});
        } catch {}
        await signOut(auth).catch(() => {}); // limpa estado Firebase para não re-logar
        clearTokens();
    },
};
