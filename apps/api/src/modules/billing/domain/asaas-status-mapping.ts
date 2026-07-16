import { ChargeStatus } from '@prisma/client';

const CONFIRMED_ASAAS_STATUSES = ['RECEIVED', 'CONFIRMED', 'RECEIVED_IN_CASH'];

export function mapAsaasStatusToChargeStatus(asaasStatus: string): ChargeStatus {
  if (CONFIRMED_ASAAS_STATUSES.includes(asaasStatus)) return 'CONFIRMED';
  if (asaasStatus === 'OVERDUE') return 'EXPIRED';
  if (asaasStatus === 'REFUNDED') return 'REFUNDED';
  if (asaasStatus === 'PENDING') return 'PENDING';
  return 'PROCESSING';
}
