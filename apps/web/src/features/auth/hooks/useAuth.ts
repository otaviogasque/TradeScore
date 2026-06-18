import { useState, useEffect } from 'react';
import { User } from '@/types';
import { getCurrentUser, setCurrentUser, clearCurrentUser } from '@/lib/utils/storage';
import { authService } from '@/features/auth/services/auth.service';

export function useAuth() {
    const [currentUser, setCurrentUserState] = useState<User | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        const user = getCurrentUser();
        if (user) setCurrentUserState(user);
        setIsLoading(false);
    }, []);

    const login = async (email: string, password: string) => {
        const user = await authService.login(email, password);
        setCurrentUser(user);
        setCurrentUserState(user);
        return user;
    };

    const logout = async () => {
        await authService.logout();
        clearCurrentUser();
        setCurrentUserState(null);
    };

    return { currentUser, isLoading, login, logout };
}