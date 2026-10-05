export interface CommissionRule {
  id: string;
  paymentMethod: string;
  percentage: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface UserCommissionSummary {
  userId: string;
  userName: string;
  totalNegotiations: number;
  totalRecovered: number;
  /** Percentual médio da faixa de atraso nas negociações da pessoa, antes do split. */
  effectiveRate: number;
  /** ownCommission + partnerCommission. */
  commission: number;
  /** Parte dela nas negociações que ela fez. */
  ownCommission: number;
  /** Parte dela como dupla nas negociações de outra pessoa. */
  partnerCommission: number;
}

export const DEFAULT_COMMISSION_PERCENTAGE = 5;
