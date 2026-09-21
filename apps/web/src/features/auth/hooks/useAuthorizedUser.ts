'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { User } from '@/types';
import { getCurrentUser } from '@/lib/utils/storage';
import { canViewModule, ModuleName } from '@/lib/utils/permissions';

/**
 * Carrega o usuário da sessão e, quando um módulo é informado, barra quem não
 * tem acesso a ele — redirecionando para o dashboard.
 *
 * Existe porque as 12 páginas do dashboard repetiam o mesmo bloco de
 * carregamento, e **só `settings` tinha a checagem de papel**. As outras onze
 * abriam para qualquer papel quando a URL era digitada na barra de endereço:
 * um operador alcançava /users, /audit, /payment-methods, /campaigns e
 * /receipts e via a casca da tela — cabeçalho, botões e filtros — com todas as
 * requisições voltando 403 (verificado em 21/09/2026).
 *
 * Não é controle de segurança: a autorização real é do backend, que recusava
 * tudo e continua recusando. É consistência — não oferecer tela que o usuário
 * não pode usar.
 *
 * O módulo usa a mesma tabela `canViewModule` que monta o menu lateral, então
 * menu e rota não podem divergir: quem não vê o item também não abre a URL.
 */
export function useAuthorizedUser(module?: ModuleName): User | null {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const router = useRouter();

  useEffect(() => {
    const user = getCurrentUser();
    if (!user) {
      router.push('/login');
      return;
    }
    if (module && !canViewModule(user.role, module)) {
      router.push('/dashboard');
      return;
    }
    setCurrentUser(user);
  }, [module, router]);

  return currentUser;
}
