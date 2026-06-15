'use client';

import { Login } from '@/features/auth/components/Login';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { useRouter } from 'next/navigation';
import { User } from '@/types';

export default function LoginPage() {
    const { login } = useAuth();
    const router = useRouter();

    const handleLogin = (user: User) => {
        router.push('/');
    };

    return <Login onLogin={handleLogin} />;
}