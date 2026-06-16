import { Negotiation } from '@/types';

export interface UserCommission {
    userId: string;
    userName: string;
    totalNegotiations: number;
    totalRecovered: number;
    commission: number;
    commissionRate: number;
    negotiations: Negotiation[];
}

export interface CommissionRate {
    userId: string;
    rate: number;
}

export interface CommissionFilters {
    startDate?: string;
    endDate?: string;
    userId?: string;
}
