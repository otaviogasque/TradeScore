'use client';

import { useEffect, useState } from 'react';
import { User } from '@/types';
import { getCurrentUser } from '@/lib/utils/storage';
import { Dashboard } from '@/features/dashboard/components/Dashboard';
import { useRouter } from 'next/navigation';

export default function DashboardPage() {
    const [currentUser, setCurrentUser] = useState<User | null>(null);
    const router = useRouter();

    useEffect(() => {
        const user = getCurrentUser();
        if (!user) router.push('/login');
        else setCurrentUser(user);
    }, []);

    if (!currentUser) return null;

    return (
        <Dashboard
            currentUser={currentUser}
            onNavigate={(page) => router.push(`/${page}`)}
            onCreateCustomer={() => router.push('/customers')}
        />
    );
}