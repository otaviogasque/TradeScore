'use client';

import { Suspense, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { setTokens } from '@/lib/api/client';
import { setCurrentUser } from '@/lib/utils/storage';

function CallbackHandler() {
    const router = useRouter();
    const searchParams = useSearchParams();

    useEffect(() => {
        const token = searchParams.get('token');
        const refreshToken = searchParams.get('refreshToken');
        const userParam = searchParams.get('user');

        if (!token || !refreshToken || !userParam) {
            router.replace('/login');
            return;
        }

        try {
            const user = JSON.parse(userParam);
            setTokens(token, refreshToken);
            setCurrentUser(user);
            router.replace('/dashboard');
        } catch {
            router.replace('/login');
        }
    }, []);

    return (
        <div className="min-h-screen bg-gray-100 flex items-center justify-center">
            <div className="text-center">
                <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600 mx-auto mb-4" />
                <p className="text-gray-600">Autenticando...</p>
            </div>
        </div>
    );
}

export default function AuthCallbackPage() {
    return (
        <Suspense fallback={
            <div className="min-h-screen bg-gray-100 flex items-center justify-center">
                <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600" />
            </div>
        }>
            <CallbackHandler />
        </Suspense>
    );
}
