'use client';

import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { User } from '@/types';
import { getCurrentUser, setCurrentUser, clearCurrentUser } from '@/lib/utils/storage';
import { authService } from '@/features/auth/services/auth.service';

interface AuthContextValue {
    currentUser: User | null;
    isLoading: boolean;
    login: (email: string, password: string) => Promise<User>;
    sessionLogin: (idToken: string) => Promise<User>;
    logout: () => Promise<void>;
    setUser: (user: User | null) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
    const [currentUser, setCurrentUserState] = useState<User | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    // Inicializa o estado a partir do localStorage — sem requisição ao servidor.
    // A validade da sessão é verificada implicitamente a cada chamada à API:
    // se o session cookie expirar, o backend retorna 401 e o cliente redireciona ao login.
    useEffect(() => {
        const user = getCurrentUser();
        if (user) setCurrentUserState(user);
        setIsLoading(false);
    }, []);

    const login = async (email: string, password: string): Promise<User> => {
        const user = await authService.login(email, password);
        setCurrentUser(user);
        setCurrentUserState(user);
        return user;
    };

    // Recebe o idToken do Firebase Client SDK, envia ao backend para criar o session cookie.
    // O cookie é HTTP-Only e gerenciado automaticamente pelo browser.
    const sessionLogin = async (idToken: string): Promise<User> => {
        const user = await authService.sessionLogin(idToken);
        setCurrentUser(user);
        setCurrentUserState(user);
        return user;
    };

    const logout = async (): Promise<void> => {
        await authService.logout();
        clearCurrentUser();
        setCurrentUserState(null);
    };

    // Permite que componentes atualizem o usuário sem chamar um endpoint
    // (ex: após atualizar perfil localmente)
    const setUser = (user: User | null) => {
        setCurrentUserState(user);
        if (user) setCurrentUser(user);
        else clearCurrentUser();
    };

    return (
        <AuthContext.Provider value={{ currentUser, isLoading, login, sessionLogin, logout, setUser }}>
            {children}
        </AuthContext.Provider>
    );
}

export function useAuthContext(): AuthContextValue {
    const ctx = useContext(AuthContext);
    if (!ctx) throw new Error('useAuthContext deve ser usado dentro de <AuthProvider>');
    return ctx;
}
