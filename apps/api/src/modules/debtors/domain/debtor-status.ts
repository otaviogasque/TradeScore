export enum DebtorStatus {
  ACTIVE = 'ACTIVE',
  IN_NEGOTIATION = 'IN_NEGOTIATION',
  AGREED = 'AGREED',
  PAID_OFF = 'PAID_OFF',
  INACTIVE = 'INACTIVE',
}

export const DEBTOR_STATUS_LABELS: Record<DebtorStatus, string> = {
  [DebtorStatus.ACTIVE]: 'Ativo',
  [DebtorStatus.IN_NEGOTIATION]: 'Em negociação',
  [DebtorStatus.AGREED]: 'Acordado',
  [DebtorStatus.PAID_OFF]: 'Quitado',
  [DebtorStatus.INACTIVE]: 'Inativo',
};

export const NEGOTIABLE_STATUSES: DebtorStatus[] = [
  DebtorStatus.ACTIVE,
  DebtorStatus.IN_NEGOTIATION,
];
