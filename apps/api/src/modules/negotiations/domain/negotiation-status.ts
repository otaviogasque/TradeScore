export enum NegotiationStatus {
  PENDING = 'PENDING',
  IN_PROGRESS = 'IN_PROGRESS',
  AGREED = 'AGREED',
  CANCELLED = 'CANCELLED',
  COMPLETED = 'COMPLETED',
}

export const NEGOTIATION_STATUS_LABELS: Record<NegotiationStatus, string> = {
  [NegotiationStatus.PENDING]: 'Pendente',
  [NegotiationStatus.IN_PROGRESS]: 'Em andamento',
  [NegotiationStatus.AGREED]: 'Acordado',
  [NegotiationStatus.CANCELLED]: 'Cancelado',
  [NegotiationStatus.COMPLETED]: 'Concluído',
};

export const CLOSEABLE_STATUSES: NegotiationStatus[] = [
  NegotiationStatus.PENDING,
  NegotiationStatus.IN_PROGRESS,
  NegotiationStatus.AGREED,
];

// Só negociações em estado terminal podem ser arquivadas — evita esconder
// da listagem padrão uma negociação ainda ativa/acionável.
export const ARCHIVABLE_STATUSES: NegotiationStatus[] = [
  NegotiationStatus.COMPLETED,
  NegotiationStatus.CANCELLED,
];
