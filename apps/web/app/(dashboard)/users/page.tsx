'use client';

import { useEffect, useState } from 'react';
import { User } from '@/types';
import { getCurrentUser } from '@/lib/utils/storage';
import { Users } from '@/features/users/components/Users';
import { useRouter } from 'next/navigation';

export default function UsersPage() {
    const [currentUser, setCurrentUser] = useState<User | null>(null);
    const router = useRouter();

    useEffect(() => {
        const user = getCurrentUser();
        if (!user) router.push('/login');
        else setCurrentUser(user);
    }, []);

    if (!currentUser) return null;

    return <Users currentUser={currentUser} />;
}