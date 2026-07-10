'use client';

import { useEffect, useState } from 'react';
import { User } from '@/types';
import { getCurrentUser } from '@/lib/utils/storage';
import { MonthlyPayments } from '@/features/payments/components/MonthlyPayments';
import { useRouter } from 'next/navigation';

export default function PaymentsPage() {
    const [currentUser, setCurrentUser] = useState<User | null>(null);
    const router = useRouter();

    useEffect(() => {
        const user = getCurrentUser();
        if (!user) router.push('/login');
        else setCurrentUser(user);
    }, []);

    if (!currentUser) return null;

    return <MonthlyPayments currentUser={currentUser} onViewCustomer={(id) => router.push(`/customers?id=${id}`)} />;
}