'use client';

import { useState } from 'react';
import { User } from '@/types';
import { getUsers, setCurrentUser, addActivityLog } from '@/utils/storage';
import { Eye, EyeOff, AlertCircle } from 'lucide-react';
import { Logo } from '@/components/layout/Logo';
import { FloatingLabelInput } from '@/components/ui/FloatingLabelInput';

interface LoginProps {
    onLogin: (user: User) => void;
}

export function Login({ onLogin }: LoginProps) {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [error, setError] = useState('');
    const [showRecovery, setShowRecovery] = useState(false);
    const [recoveryEmail, setRecoveryEmail] = useState('');
    const [recoverySuccess, setRecoverySuccess] = useState(false);

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');

        try {
            const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3333'}/auth/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, password }),
            });

            if (!response.ok) {
                setError('Email ou senha inválidos');
                return;
            }

            const data = await response.json();

            // Salva tokens
            localStorage.setItem('accessToken', data.accessToken);
            localStorage.setItem('refreshToken', data.refreshToken);

            setCurrentUser(data.user);
            onLogin(data.user);
        } catch (err) {
            setError('Erro ao conectar com o servidor');
        }
    };

    const handleRecovery = (e: React.FormEvent) => {
        e.preventDefault();
        const users = getUsers();
        const user = users.find(u => u.email === recoveryEmail);

        if (user) {
            setRecoverySuccess(true);
            setTimeout(() => {
                setShowRecovery(false);
                setRecoverySuccess(false);
                setRecoveryEmail('');
            }, 3000);
        } else {
            setError('Email não encontrado no sistema');
        }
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
                            {error && (
                                <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-center gap-2">
                                    <AlertCircle className="w-5 h-5 text-red-600" />
                                    <p className="text-red-700">{error}</p>
                                </div>
                            )}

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
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="seu@email.com"
                        required
                    />

                    <div className="relative">
                        <FloatingLabelInput
                            label="Senha"
                            type={showPassword ? 'text' : 'password'}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="••••••••"
                            required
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
                        className="w-full bg-[#0066ff] text-white py-3 rounded-md hover:bg-[#0052cc] transition"
                    >
                        Entrar
                    </button>
                </form>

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