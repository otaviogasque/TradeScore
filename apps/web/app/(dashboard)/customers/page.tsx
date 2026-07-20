'use client';

import { Suspense, useEffect, useState } from 'react';
import { User } from '@/types';
import { getCurrentUser } from '@/lib/utils/storage';
import { Customers } from '@/features/customers/components/Customers';
import { useRouter, useSearchParams } from 'next/navigation';

function CustomersPageContent() {
    const [currentUser, setCurrentUser] = useState<User | null>(null);
    const router = useRouter();
    const searchParams = useSearchParams();

    useEffect(() => {
        const user = getCurrentUser();
        if (!user) router.push('/login');
        else setCurrentUser(user);
    }, []);

    if (!currentUser) return null;

    return (
        <Customers
            currentUser={currentUser}
            selectedCustomerId={searchParams.get('id')}
            onSelectCustomer={(id) => router.replace(id ? `/customers?id=${id}` : '/customers')}
            onClearSelection={() => router.replace('/customers')}
        />
    );
}

export default function CustomersPage() {
    return (
        <Suspense fallback={null}>
            <CustomersPageContent />
        </Suspense>
    );
}
