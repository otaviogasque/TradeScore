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
  effectiveRate: number;
  commission: number;
}

export const DEFAULT_COMMISSION_PERCENTAGE = 5;
