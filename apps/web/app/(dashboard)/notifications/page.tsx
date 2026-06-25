'use client';

import { useEffect, useState } from 'react';
import { User } from '@/types';
import { getCurrentUser } from '@/lib/utils/storage';
import { Notifications } from '@/features/notifications/components/Notifications';
import { useRouter } from 'next/navigation';

export default function NotificationsPage() {
    const [currentUser, setCurrentUser] = useState<User | null>(null);
    const router = useRouter();

    useEffect(() => {
        const user = getCurrentUser();
        if (!user) router.push('/login');
        else setCurrentUser(user);
    }, []);

    if (!currentUser) return null;

    return <Notifications currentUser={currentUser} />;
}
