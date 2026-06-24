'use client';

import { useEffect, useState } from 'react';
import { User } from '@/types';
import { getCurrentUser } from '@/lib/utils/storage';
import { Debtors } from '@/features/debtors/components/Debtors';
import { useRouter } from 'next/navigation';

export default function DebtorsPage() {
    const [currentUser, setCurrentUser] = useState<User | null>(null);
    const router = useRouter();

    useEffect(() => {
        const user = getCurrentUser();
        if (!user) router.push('/login');
        else setCurrentUser(user);
    }, []);

    if (!currentUser) return null;

    return <Debtors currentUser={currentUser} />;
}