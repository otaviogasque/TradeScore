import { ChargeStatus } from '@prisma/client';

// Status de uma Order do PayPal (v2 Checkout Orders) após a captura:
// CREATED/SAVED/PAYER_ACTION_REQUIRED = ainda não concluída (cliente não aprovou/
// capturou ainda); APPROVED = aprovada mas não capturada (não deveria persistir —
// capturamos logo após o retorno do cliente); COMPLETED = pagamento efetivado;
// VOIDED = anulada.
export function mapPaypalOrderStatusToChargeStatus(status: string): ChargeStatus {
  switch (status) {
    case 'COMPLETED':
      return 'CONFIRMED';
    case 'VOIDED':
      return 'CANCELLED';
    case 'APPROVED':
    case 'PAYER_ACTION_REQUIRED':
      return 'PROCESSING';
    case 'CREATED':
    case 'SAVED':
      return 'PENDING';
    default:
      return 'FAILED';
  }
}

// Status de uma Subscription do PayPal (Billing) — usado no webhook pra decidir se
// a assinatura em si (não uma cobrança específica) está ativa/cancelada.
export function mapPaypalSubscriptionStatusToChargeStatus(status: string): ChargeStatus {
  switch (status) {
    case 'ACTIVE':
      return 'CONFIRMED';
    case 'CANCELLED':
      return 'CANCELLED';
    case 'EXPIRED':
      return 'EXPIRED';
    case 'SUSPENDED':
      return 'FAILED';
    default:
      return 'PENDING';
  }
}
