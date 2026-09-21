'use client';

import { useAuthorizedUser } from '@/features/auth/hooks/useAuthorizedUser';

import { Commissions } from '@/features/commissions/components/Commissions';

export default function CommissionsPage() {
    const currentUser = useAuthorizedUser('negotiations');
    if (!currentUser) return null;

    return <Commissions currentUser={currentUser} />;
}