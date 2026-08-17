import { InvalidOperationException } from '../../../shared/exceptions/app.exceptions';

/// Só os campos que a regra precisa — assim qualquer objeto de cliente serve
/// (o Customer do Prisma, o cliente embutido numa negociação, um mock de teste).
export interface BlacklistState {
  name?: string | null;
  blacklistedAt?: Date | string | null;
  blacklistReason?: string | null;
}

export function isBlacklisted(customer: BlacklistState | null | undefined): boolean {
  return !!customer?.blacklistedAt;
}

/**
 * Recusa criar negociação, cobrança ou link de pagamento para cliente na
 * blacklist. Guarda de servidor, não de tela: a API é chamável direto, então
 * esconder o botão no frontend não é bloqueio nenhum.
 *
 * A mensagem carrega o motivo porque quem topa nesse erro (um operador tentando
 * cobrar) não tem acesso a decidir nem a remover — precisa saber o que dizer ao
 * pedir revisão à liderança. Sem o motivo, o erro só diz "não pode" e gera uma
 * ida e volta.
 */
export function assertCustomerNotBlacklisted(
  customer: BlacklistState | null | undefined,
  action = 'cobrar este cliente',
): void {
  if (!isBlacklisted(customer)) return;
  const reason = customer!.blacklistReason?.trim();
  throw new InvalidOperationException(
    `Não é possível ${action}: cliente na blacklist` +
      (reason ? ` (${reason})` : '') +
      '. Peça a revisão a um gestor ou administrador.',
  );
}
