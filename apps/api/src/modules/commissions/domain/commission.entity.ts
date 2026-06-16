export interface UserCommissionSummary {
  userId: string;
  userName: string;
  totalNegotiations: number;
  totalRecovered: number;
  commissionRate: number;
  commission: number;
}

export const DEFAULT_COMMISSION_RATE = 5;
