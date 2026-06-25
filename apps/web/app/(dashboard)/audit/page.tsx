'use client';

import { useEffect, useState } from 'react';
import { User } from '@/types';
import { getCurrentUser } from '@/lib/utils/storage';
import { useRouter } from 'next/navigation';
import { Audit } from '@/features/audit/components/Audit';

export default function AuditPage() {
    const [currentUser, setCurrentUser] = useState<User | null>(null);
    const router = useRouter();

    useEffect(() => {
        const user = getCurrentUser();
        if (!user) router.push('/login');
        else setCurrentUser(user);
    }, []);

    if (!currentUser) return null;

    return <Audit currentUser={currentUser} />;
}