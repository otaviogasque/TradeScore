import { ChargeStatus } from '@prisma/client';

// EnumStatusTransaction da Cielo: NotFinished=0, Authorized=1, PaymentConfirmed=2,
// Denied=3, Voided=10, Refunded=11, Pending=12, Aborted=13, Scheduled=20.
export function mapCieloStatusToChargeStatus(status: number): ChargeStatus {
  switch (status) {
    case 2:
      return 'CONFIRMED';
    case 3:
    case 13:
      return 'FAILED';
    case 10:
      return 'CANCELLED';
    case 11:
      return 'REFUNDED';
    case 12:
    case 20:
      return 'PENDING';
    default:
      return 'PROCESSING';
  }
}
