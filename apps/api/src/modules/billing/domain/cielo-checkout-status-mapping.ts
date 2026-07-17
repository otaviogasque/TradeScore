import { ChargeStatus } from '@prisma/client';

// payment_status do Checkout Cielo vem como texto em inglês na consulta autenticada
// (payment.status), diferente da API 3.0 direta (código numérico — ver
// cielo-status-mapping.ts). Tabela oficial: Pending, Paid, Denied, Expired, Voided,
// NotFinalized, Authorized, AuthorizedIdPayPending.
export function mapCieloCheckoutStatusToChargeStatus(status: string): ChargeStatus {
  switch (status) {
    case 'Paid':
      return 'CONFIRMED';
    case 'Denied':
    case 'NotFinalized':
      return 'FAILED';
    case 'Expired':
      return 'EXPIRED';
    case 'Voided':
      return 'CANCELLED';
    case 'Pending':
      return 'PENDING';
    // Aprovado pelo emissor mas ainda aguardando captura do lojista (válido por até
    // 15 dias) — não é "pago" ainda do nosso lado.
    case 'Authorized':
    case 'AuthorizedIdPayPending':
      return 'PROCESSING';
    default:
      return 'PROCESSING';
  }
}
