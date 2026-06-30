'use client';

import { useState, useEffect } from 'react';
import { User } from '@/types';
import { useAuthContext } from '@/features/auth/contexts/AuthContext';
import { authService } from '@/features/auth/services/auth.service';
import { validateLoginForm, LoginFormErrors } from '@/features/auth/schemas/login-schema';
import { setTokens } from '@/lib/api/client';
import { setCurrentUser } from '@/lib/utils/storage';
import { auth } from '@/lib/firebase';
import { SAMLAuthProvider, GoogleAuthProvider, signInWithRedirect, getRedirectResult } from 'firebase/auth';
import { Eye, EyeOff, AlertCircle } from 'lucide-react';
import { Logo } from '@/components/layout/Logo';
import { FloatingLabelInput } from '@/components/ui/FloatingLabelInput';

interface LoginProps {
    onLogin: (user: User) => void;
}

export function Login({ onLogin }: LoginProps) {
    const { login, sessionLogin } = useAuthContext();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [error, setError] = useState('');
    const [formErrors, setFormErrors] = useState<LoginFormErrors>({});
    const [isLoading, setIsLoading] = useState(false);
    const [isSsoLoading, setIsSsoLoading] = useState(false);
    const [showRecovery, setShowRecovery] = useState(false);
    const [recoveryEmail, setRecoveryEmail] = useState('');
    const [recoverySuccess, setRecoverySuccess] = useState(false);

    useEffect(() => {
        // 1. Tokens enviados pelo fluxo SAML direto (passport-saml no backend)
        const params = new URLSearchParams(window.location.search);
        const samlAccess = params.get('saml_access');
        const samlRefresh = params.get('saml_refresh');
        const samlUserEncoded = params.get('saml_user');

        if (samlAccess && samlRefresh && samlUserEncoded) {
            try {
                const user = JSON.parse(atob(samlUserEncoded));
                setTokens(samlAccess, samlRefresh);
                setCurrentUser(user);
                window.history.replaceState({}, '', '/login');
                onLogin(user);
            } catch {
                setError('Erro ao processar login SSO. Tente novamente.');
            }
            return;
        }

        // 2. Resultado do signInWithRedirect (Firebase SSO)
        // getRedirectResult só retorna algo quando a página acabou de ser carregada
        // após um redirect do Firebase/IdP — em navegações normais retorna null.
        setIsSsoLoading(true);
        getRedirectResult(auth)
            .then(async (result) => {
                if (!result) return;
                const idToken = await result.user.getIdToken();
                const user = await sessionLogin(idToken);
                onLogin(user);
            })
            .catch((err) => {
                const code: string = err?.code ?? '';
                if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return;
                if (err) setError(`Falha no login SSO: ${err?.message ?? code}`);
            })
            .finally(() => setIsSsoLoading(false));

        const savedError = sessionStorage.getItem('sso_error');
        if (savedError) {
            setError(savedError);
            sessionStorage.removeItem('sso_error');
        }
    }, []);

    const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setError('');

        const errors = validateLoginForm({ email, password });
        setFormErrors(errors);
        if (Object.keys(errors).length > 0) return;

        setIsLoading(true);
        try {
            const user = await login(email, password);
            onLogin(user);
        } catch {
            setError('Email ou senha inválidos');
        } finally {
            setIsLoading(false);
        }
    };

    // Fluxo Firebase Session Cookie via redirect:
    // 1. signInWithRedirect redireciona ao Firebase/IdP (sem popup, sem COOP)
    // 2. Após autenticação o IdP redireciona de volta para esta página
    // 3. getRedirectResult no useEffect acima captura o resultado e cria o session cookie
    const handleSsoLogin = () => {
        setIsSsoLoading(true);
        setError('');
        const samlProviderId = process.env.NEXT_PUBLIC_FIREBASE_SAML_PROVIDER_ID?.trim();
        const provider = samlProviderId
            ? new SAMLAuthProvider(samlProviderId)
            : new GoogleAuthProvider();
        // signInWithRedirect navega para fora — isSsoLoading fica true até a página sair
        signInWithRedirect(auth, provider).catch((err: any) => {
            setError(`Falha ao iniciar login SSO: ${err?.message ?? 'erro desconhecido'}`);
            setIsSsoLoading(false);
        });
    };

    const handleRecovery = (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setRecoverySuccess(true);
        setTimeout(() => {
            setShowRecovery(false);
            setRecoverySuccess(false);
            setRecoveryEmail('');
        }, 3000);
    };

    if (showRecovery) {
        return (
            <div className="min-h-screen bg-gray-100 flex items-center justify-center p-4">
                <div className="bg-white rounded-lg shadow-xl p-8 w-full max-w-md">
                    <div className="flex flex-col items-center mb-8">
                        <Logo textColor="#1a1a1a" size="medium" className="mb-4" />
                        <p className="text-gray-600">Recuperação de Senha</p>
                    </div>

                    {recoverySuccess ? (
                        <div className="bg-green-50 border border-green-200 rounded-lg p-4 mb-6">
                            <p className="text-green-700 text-center">
                                ✓ Instruções enviadas para seu email!
                            </p>
                        </div>
                    ) : (
                        <form onSubmit={handleRecovery} className="space-y-6">
                            <FloatingLabelInput
                                label="Email"
                                type="email"
                                value={recoveryEmail}
                                onChange={(e) => setRecoveryEmail(e.target.value)}
                                required
                            />

                            <button
                                type="submit"
                                className="w-full bg-[#0066ff] text-white py-3 rounded-md hover:bg-[#0052cc] transition"
                            >
                                Enviar Instruções
                            </button>

                            <button
                                type="button"
                                onClick={() => {
                                    setShowRecovery(false);
                                    setError('');
                                }}
                                className="w-full text-[#0066ff] hover:text-[#0052cc]"
                            >
                                Voltar ao Login
                            </button>
                        </form>
                    )}
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-gray-100 flex items-center justify-center p-4">
            <div className="bg-white rounded-lg shadow-xl p-8 w-full max-w-md">
                <div className="flex flex-col items-center mb-8">
                    <Logo textColor="#1a1a1a" size="medium" className="mb-4" />
                    <p className="text-gray-600">Sistema de Gestão de Cobrança</p>
                </div>

                <form onSubmit={handleLogin} className="space-y-6">
                    {error && (
                        <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-center gap-2">
                            <AlertCircle className="w-5 h-5 text-red-600" />
                            <p className="text-red-700">{error}</p>
                        </div>
                    )}

                    <FloatingLabelInput
                        label="Email"
                        type="email"
                        value={email}
                        onChange={(e) => { setEmail(e.target.value); setFormErrors(prev => ({ ...prev, email: undefined })); }}
                        placeholder="seu@email.com"
                        error={formErrors.email}
                    />

                    <div className="relative">
                        <FloatingLabelInput
                            label="Senha"
                            type={showPassword ? 'text' : 'password'}
                            value={password}
                            onChange={(e) => { setPassword(e.target.value); setFormErrors(prev => ({ ...prev, password: undefined })); }}
                            placeholder="••••••••"
                            error={formErrors.password}
                        />
                        <button
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-700"
                        >
                            {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                        </button>
                    </div>

                    <button
                        type="button"
                        onClick={() => setShowRecovery(true)}
                        className="text-[#0066ff] hover:text-[#0052cc]"
                    >
                        Esqueceu sua senha?
                    </button>

                    <button
                        type="submit"
                        disabled={isLoading}
                        className="w-full bg-[#0066ff] text-white py-3 rounded-md hover:bg-[#0052cc] transition disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                        {isLoading ? 'Entrando...' : 'Entrar'}
                    </button>
                </form>

                <div className="mt-6">
                    <div className="relative flex items-center">
                        <div className="flex-grow border-t border-gray-200" />
                        <span className="mx-4 text-gray-400 text-sm">ou</span>
                        <div className="flex-grow border-t border-gray-200" />
                    </div>
                    <button
                        type="button"
                        disabled={isSsoLoading}
                        onClick={handleSsoLogin}
                        className="mt-4 w-full border border-gray-300 text-gray-700 py-3 rounded-md hover:bg-gray-50 transition flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                        {isSsoLoading ? (
                            <svg className="animate-spin h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                            </svg>
                        ) : (
                            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                                <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                            </svg>
                        )}
                        {isSsoLoading ? 'Aguarde...' : 'Entrar com SSO'}
                    </button>
                </div>

                <div className="mt-8 pt-6 border-t border-gray-200">
                    <p className="text-gray-600 text-center mb-3">Contas de demonstração:</p>
                    <div className="space-y-2 text-sm">
                        <div className="bg-gray-50 p-3 rounded">
                            <p className="text-gray-700"><strong>Admin:</strong> adm@tradestars.com.br / admin123</p>
                        </div>
                        <div className="bg-gray-50 p-3 rounded">
                            <p className="text-gray-700"><strong>Gestor:</strong> filipe@gairup.app / gestor123</p>
                        </div>
                        <div className="bg-gray-50 p-3 rounded">
                            <p className="text-gray-700"><strong>Operador:</strong> geniluka@gmail.com / operador123</p>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
