'use client';

import { useAuthorizedUser } from '@/features/auth/hooks/useAuthorizedUser';

import { Receipts } from '@/features/receipts/components/Receipts';

export default function ReceiptsPage() {
    const currentUser = useAuthorizedUser('receipts');
    if (!currentUser) return null;

    return <Receipts currentUser={currentUser} />;
}
