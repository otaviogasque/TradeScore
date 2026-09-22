'use client';

import { useEffect, useState } from 'react';
import { User } from '@/types';
import { setCurrentUser as persistCurrentUser } from '@/lib/utils/storage';
import { Users } from '@/features/users/components/Users';
import { useAuthorizedUser } from '@/features/auth/hooks/useAuthorizedUser';

export default function UsersPage() {
    const usuarioAutorizado = useAuthorizedUser('users');

    // Esta pagina mantem copia local do usuario, ao contrario das outras: ela e
    // a unica em que a pessoa pode editar a SI MESMA (ex.: um TEI voltando de
    // "gestor" pra "dev" depois de testar outro perfil). Sem a copia, a tela
    // seguiria com o papel antigo ate um novo login.
    const [currentUser, setCurrentUser] = useState<User | null>(null);
    useEffect(() => {
        if (usuarioAutorizado) setCurrentUser(usuarioAutorizado);
    }, [usuarioAutorizado]);

    const handleSelfUpdate = (updatedUser: User) => {
        setCurrentUser(updatedUser);
        persistCurrentUser(updatedUser);
    };

    if (!currentUser) return null;

    return <Users currentUser={currentUser} onSelfUpdate={handleSelfUpdate} />;
}
