'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { User } from '@/types';
import { getCurrentUser } from '@/lib/utils/storage';
import { Guia } from '@/features/docs/components/Guia';

/**
 * Guia de uso, em /docs.
 *
 * Fica no grupo (dashboard) de propósito: herda a barra lateral e a exigência de
 * login, então o guia não é público. NÃO tem item no menu — a rota é alcançável
 * só por endereço, como pedido. Para publicar, basta acrescentar a entrada em
 * `Sidebar.tsx` e tirar o aviso "Página ainda não divulgada" de `Guia.tsx`.
 *
 * Sem checagem de papel para LER: o guia descreve o que cada perfil pode fazer e
 * serve a todos eles — o Operador é justamente o principal leitor. Editar o texto
 * é de ADMIN/DEV, checado na própria rota da API (ver guide.controller.ts).
 */
export default function DocsPage() {
    const [currentUser, setCurrentUser] = useState<User | null>(null);
    const router = useRouter();

    useEffect(() => {
        const user = getCurrentUser();
        if (!user) router.push('/login');
        else setCurrentUser(user);
    }, []);

    if (!currentUser) return null;

    return <Guia currentUser={currentUser} />;
}
