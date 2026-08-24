'use client';

import { useEffect, useState } from 'react';
import { User } from '@/types';
import { getCurrentUser, setCurrentUser as persistCurrentUser } from '@/lib/utils/storage';
import { Users } from '@/features/users/components/Users';
import { useRouter } from 'next/navigation';

export default function UsersPage() {
    const [currentUser, setCurrentUser] = useState<User | null>(null);
    const router = useRouter();

    useEffect(() => {
        const user = getCurrentUser();
        if (!user) router.push('/login');
        else setCurrentUser(user);
    }, []);

    // Mantém currentUser (aqui e no localStorage) em sincronia quando o próprio
    // usuário edita a si mesmo — ex.: volta de "gestor" pra "dev" depois de
    // testar outro perfil. Sem isso, a página continuaria com o papel antigo
    // até um novo login.
    const handleSelfUpdate = (updatedUser: User) => {
        setCurrentUser(updatedUser);
        persistCurrentUser(updatedUser);
    };

    if (!currentUser) return null;

    return <Users currentUser={currentUser} onSelfUpdate={handleSelfUpdate} />;
}