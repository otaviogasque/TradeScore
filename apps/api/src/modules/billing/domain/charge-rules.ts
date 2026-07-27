import { ChargeStatus, PaymentAttemptStatus, PaymentGateway } from '@prisma/client';

const NON_CANCELLABLE_CHARGE_STATUSES: ChargeStatus[] = ['CONFIRMED', 'CANCELLED', 'REFUNDED'];
const TERMINAL_CHARGE_STATUSES: ChargeStatus[] = ['CONFIRMED', 'CANCELLED', 'FAILED', 'REFUNDED', 'EXPIRED'];
// Só cobranças encerradas por cancelamento, expiração ou falha liberam uma nova
// tentativa sob a mesma idempotencyKey — CONFIRMED/REFUNDED continuam bloqueando reuso.
const IDEMPOTENCY_ALLOWS_NEW_CHARGE_STATUSES: ChargeStatus[] = ['CANCELLED', 'EXPIRED', 'FAILED'];

export function canCancelCharge(status: ChargeStatus): boolean {
  return !NON_CANCELLABLE_CHARGE_STATUSES.includes(status);
}

export function isChargeIdempotencyReusable(status: ChargeStatus): boolean {
  return !IDEMPOTENCY_ALLOWS_NEW_CHARGE_STATUSES.includes(status);
}

export function canRegisterAttempt(status: ChargeStatus): boolean {
  return !TERMINAL_CHARGE_STATUSES.includes(status);
}

export function chargeStatusForAttempt(status: PaymentAttemptStatus): ChargeStatus {
  switch (status) {
    case 'SUCCEEDED':
      return 'CONFIRMED';
    case 'ERROR':
      return 'FAILED';
    case 'TIMEOUT':
    case 'REJECTED':
      return 'PENDING';
  }
}

// gateway=MANUAL sempre depende de comprovante validado (ConfirmManualChargeUseCase).
// Cielo recorrente MANUAL (ver CreateCieloRecurringChargeUseCase) é a mesma ideia,
// só que preservando gateway=CIELO — precisa do mesmo comprovante+confirmação, nunca
// do cartão tokenizado/scheduler (que só existe no recorrente automático).
export function isManuallyConfirmableCharge(charge: { gateway: PaymentGateway; metadata: unknown }): boolean {
  if (charge.gateway === 'MANUAL') return true;
  if (charge.gateway !== 'CIELO') return false;
  return Boolean(
    charge.metadata && typeof charge.metadata === 'object' && (charge.metadata as { manual?: boolean }).manual === true,
  );
}

// Charge.metadata guarda o cardToken tokenizado pela Cielo pra recobrar os ciclos
// recorrentes (ver ProcessCieloRecurringChargesUseCase) — é um dado que permite
// cobrar o cartão de novo, nunca deve sair em nenhuma resposta HTTP pro
// admin/backoffice (diferente de installments/cycleIndex/description, que são só
// informativos). Usado pelos endpoints que hoje devolvem a Charge/metadata quase
// crua (GetChargeUseCase, GetPaymentHistoryUseCase) — o checkout público
// (GetPublicCheckoutUseCase) já não tem esse risco, monta a resposta a dedo.
export function redactChargeMetadata(metadata: unknown): unknown {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) return metadata;
  if (!('cardToken' in metadata)) return metadata;
  const { cardToken: _cardToken, ...rest } = metadata as Record<string, unknown>;
  return rest;
}
