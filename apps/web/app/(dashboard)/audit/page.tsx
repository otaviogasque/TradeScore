'use client';

import { useEffect, useState } from 'react';
import { User } from '@/types';
import { getCurrentUser } from '@/utils/storage';
import { useRouter } from 'next/navigation';

export default function AuditPage() {
    const [currentUser, setCurrentUser] = useState<User | null>(null);
    const router = useRouter();

    useEffect(() => {
        const user = getCurrentUser();
        if (!user) router.push('/login');
        else setCurrentUser(user);
    }, []);

    if (!currentUser) return null;

    return (
        <div className="p-8">
            <h1 className="text-2xl font-semibold text-gray-900">Auditoria</h1>
            <p className="text-gray-600 mt-2">Em desenvolvimento.</p>
        </div>
    );
}