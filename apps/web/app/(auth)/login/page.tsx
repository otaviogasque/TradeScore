'use client';

import { Login } from '@/features/auth/components/Login';
import { useRouter } from 'next/navigation';
import { User } from '@/types';

export default function LoginPage() {
    const router = useRouter();

    const handleLogin = (user: User) => {
        router.push('/');
    };

    return <Login onLogin={handleLogin} />;
}