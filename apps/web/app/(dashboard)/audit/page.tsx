'use client';

import { useAuthorizedUser } from '@/features/auth/hooks/useAuthorizedUser';

import { Audit } from '@/features/audit/components/Audit';

export default function AuditPage() {
    const currentUser = useAuthorizedUser('audit');
    if (!currentUser) return null;

    return <Audit currentUser={currentUser} />;
}