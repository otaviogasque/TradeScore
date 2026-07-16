'use client';

import { useEffect, useState } from 'react';
import { User } from '@/types';
import { getCurrentUser } from '@/lib/utils/storage';
import { Settings } from '@/features/settings/components/Settings';
import { useRouter } from 'next/navigation';

export default function SettingsPage() {
    const [currentUser, setCurrentUser] = useState<User | null>(null);
    const router = useRouter();

    useEffect(() => {
        const user = getCurrentUser();
        if (!user) router.push('/login');
        else if (user.role === 'operador') router.push('/dashboard');
        else setCurrentUser(user);
    }, []);

    if (!currentUser) return null;

    return <Settings currentUser={currentUser} />;
}
