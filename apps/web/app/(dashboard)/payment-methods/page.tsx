'use client';

import { useAuthorizedUser } from '@/features/auth/hooks/useAuthorizedUser';

import { PaymentMethods } from '@/features/payments/components/PaymentMethods';

export default function PaymentMethodsPage() {
    const currentUser = useAuthorizedUser('payment_methods');
    if (!currentUser) return null;

    return <PaymentMethods currentUser={currentUser} />;
}
