'use client';

import { useRouter } from 'next/navigation';
import { MonthlyPayments } from '@/features/payments/components/MonthlyPayments';
import { useAuthorizedUser } from '@/features/auth/hooks/useAuthorizedUser';

export default function PaymentsPage() {
    const router = useRouter();
    const currentUser = useAuthorizedUser('negotiations');

    if (!currentUser) return null;

    return <MonthlyPayments currentUser={currentUser} onViewCustomer={(id) => router.push(`/customers?id=${id}`)} />;
}
