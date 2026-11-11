import { ChargeStatus, PaymentAttemptStatus } from '@prisma/client';

/**
 * Limite de tentativas de cartão pelo link público, POR COBRANÇA (OBS-003 do
 * relatório de segurança de 10/11/2026).
 *
 * O @Throttle da rota (5/min) conta por IP e na memória de cada instância da
 * Vercel: forjar o IP ou cair em outra instância zera a conta. Este limite fica
 * no banco (payment_attempts), vale para todas as instâncias e não depende de
 * IP nenhum — quem tem o link consegue no máximo isto, de qualquer origem.
 *
 * 10 por hora: o cliente que erra o número, tem o cartão recusado e tenta
 * outro cabe com folga; teste de cartão em massa ("card testing") não.
 */
export const PUBLIC_CARD_ATTEMPTS_MAX = 10;
export const PUBLIC_CARD_ATTEMPTS_WINDOW_MS = 60 * 60 * 1000;

/** Marca da tentativa reservada e ainda sem resposta da Cielo. */
export const PUBLIC_CARD_ATTEMPT_IN_PROGRESS = 'PUBLIC_CARD_IN_PROGRESS';

/** Resultado da Cielo → status da tentativa. Só recusa explícita vira REJECTED. */
export function attemptStatusForCardResult(status: ChargeStatus): PaymentAttemptStatus {
  return status === 'FAILED' ? 'REJECTED' : 'SUCCEEDED';
}
