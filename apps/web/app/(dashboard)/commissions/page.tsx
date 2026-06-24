'use client';

import { useEffect, useState } from 'react';
import { User } from '@/types';
import { getCurrentUser } from '@/lib/utils/storage';
import { Commissions } from '@/features/commissions/components/Commissions';
import { useRouter } from 'next/navigation';

export default function CommissionsPage() {
    const [currentUser, setCurrentUser] = useState<User | null>(null);
    const router = useRouter();

    useEffect(() => {
        const user = getCurrentUser();
        if (!user) router.push('/login');
        else setCurrentUser(user);
    }, []);

    if (!currentUser) return null;

    return <Commissions currentUser={currentUser} />;
}