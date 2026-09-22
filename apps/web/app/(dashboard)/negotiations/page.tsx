'use client';

import { useRouter } from 'next/navigation';
import { Negotiations } from '@/features/negotiations/components/Negotiations';
import { useAuthorizedUser } from '@/features/auth/hooks/useAuthorizedUser';

export default function NegotiationsPage() {
    const router = useRouter();
    const currentUser = useAuthorizedUser('negotiations');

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
