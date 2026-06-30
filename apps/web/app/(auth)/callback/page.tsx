'use client';

import { Suspense, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { setCurrentUser } from '@/lib/utils/storage';

function CallbackHandler() {
    const router = useRouter();
    const searchParams = useSearchParams();

    useEffect(() => {
        // Tokens de autenticação são definidos pelo backend como cookies HTTP-Only.
        // A página de callback apenas inicializa o estado React com o objeto user.
        const userParam = searchParams.get('user');

        try {
            if (userParam) {
                const user = JSON.parse(userParam);
                setCurrentUser(user);
            }
            router.replace('/');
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
