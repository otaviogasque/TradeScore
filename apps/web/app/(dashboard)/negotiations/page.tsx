'use client';

import { useEffect, useState } from 'react';
import { User } from '@/types';
import { getCurrentUser } from '@/lib/utils/storage';
import { Negotiations } from '@/features/negotiations/components/Negotiations';
import { useRouter } from 'next/navigation';

export default function NegotiationsPage() {
    const [currentUser, setCurrentUser] = useState<User | null>(null);
    const router = useRouter();

    useEffect(() => {
        const user = getCurrentUser();
        if (!user) router.push('/login');
        else setCurrentUser(user);
    }, []);

    if (!currentUser) return null;

    return (
        <Negotiations
            currentUser={currentUser}
            onViewCustomer={(id) => router.push(`/customers?id=${id}`)}
            onViewPaymentLinks={(customerId, negotiationId) =>
                router.push(`/customers?id=${customerId}&view=links&negotiationId=${negotiationId}`)
            }
        />
    );
}