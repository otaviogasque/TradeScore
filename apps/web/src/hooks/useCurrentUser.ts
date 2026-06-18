import { useState, useEffect } from 'react';
import { User } from '@/types';
import { getCurrentUser, setCurrentUser, clearCurrentUser } from '@/lib/utils/storage';
import { useRouter } from 'next/navigation';

export function useCurrentUser(redirectIfUnauthenticated = false) {
    const [currentUser, setCurrentUserState] = useState<User | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const router = useRouter();

    useEffect(() => {
        const user = getCurrentUser();
        if (!user && redirectIfUnauthenticated) {
            router.push('/login');
        } else {
            setCurrentUserState(user);
        }
        setIsLoading(false);
    }, []);

    const updateUser = (user: User) => {
        setCurrentUser(user);
        setCurrentUserState(user);
    };

    const clearUser = () => {
        clearCurrentUser();
        setCurrentUserState(null);
    };

    return { currentUser, isLoading, updateUser, clearUser };
}

