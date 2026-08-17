'use client';

import { useState } from 'react';
import { User } from '@/types';
import { useAuthContext } from '@/features/auth/contexts/AuthContext';
import { AlertCircle } from 'lucide-react';
import { Logo } from '@/components/layout/Logo';
import { traduzirErroDeLogin } from '@/features/auth/utils/login-errors';

interface LoginProps {
    onLogin: (user: User) => void;
}

const SAML_PROVIDER_ID = (() => {
    const v = process.env.NEXT_PUBLIC_FIREBASE_SAML_PROVIDER_ID?.trim();
    if (!v) throw new Error('NEXT_PUBLIC_FIREBASE_SAML_PROVIDER_ID is not configured');
    return v;
})();

export function Login({ onLogin }: LoginProps) {
    const { sessionLogin } = useAuthContext();
    const [error, setError] = useState('');
    const [isLoading, setIsLoading] = useState(false);

    const handleGoogleLogin = async () => {
        setIsLoading(true);
        setError('');
        try {
            // Carregado sob demanda — evita a cadeia de rede do Firebase (iframe de
            // auth + getProjectConfig) já no carregamento inicial da tela de login.
            const [{ auth }, { SAMLAuthProvider, signInWithPopup }] = await Promise.all([
                import('@/lib/firebase'),
                import('firebase/auth'),
            ]);
            const provider = new SAMLAuthProvider(SAML_PROVIDER_ID);
            const result = await signInWithPopup(auth, provider);
            const idToken = await result.user.getIdToken();
            const user = await sessionLogin(idToken);
            onLogin(user);
        } catch (err: unknown) {
            // A tradução decide também o que NÃO merece aviso: fechar a janela de
            // acesso no meio do caminho não é erro. Antes isso era um `if` solto aqui
            // para um único código, e a mensagem exibida era a crua do provedor.
            const mensagem = traduzirErroDeLogin(err);
            if (mensagem) setError(mensagem);
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-[#f5f5f5] flex items-center justify-center p-4">
            <div className="bg-white rounded-sm shadow-xl p-8 w-full max-w-md">
                <div className="flex flex-col items-center mb-10">
                    <Logo textColor="#000000" size="medium" className="mb-4" />
                    <p className="text-text-secondary">Sistema de Gestão de Cobrança</p>
                </div>

                {error && (
                    <div className="bg-[#ff0000]/10 border border-[#ff0000] rounded-sm p-4 flex items-center gap-2 mb-6">
                        {/* Ícone mantém a cor cheia (grafismo exige só 3:1); o texto vai a preto.
                            Vermelho sobre o próprio fundo a 10% dá 3.81:1 e reprova AA. */}
                        <AlertCircle className="w-5 h-5 text-status-danger shrink-0" />
                        <p className="text-black">{error}</p>
                    </div>
                )}

                <button
                    type="button"
                    disabled={isLoading}
                    onClick={handleGoogleLogin}
                    className="w-full border-2 border-light-400 text-text-primary py-3 rounded-sm hover:bg-light-200 hover:border-light-400 transition flex items-center justify-center gap-3 disabled:opacity-60 disabled:cursor-not-allowed"
                >
                    {isLoading ? (
                        <svg className="animate-spin h-5 w-5 text-text-secondary" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                        </svg>
                    ) : (
                        <svg className="w-5 h-5" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                            <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
                            <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                            <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05" />
                            <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
                        </svg>
                    )}
                    <span className="">{isLoading ? 'Aguarde...' : 'Entrar com Google'}</span>
                </button>
            </div>
        </div>
    );
}
