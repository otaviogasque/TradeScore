export interface CommissionRule {
    id: string;
    paymentMethod: string;
    percentage: number;
    createdAt: string;
    updatedAt: string;
}

export interface UserCommission {
    userId: string;
    userName: string;
    totalNegotiations: number;
    totalRecovered: number;
    effectiveRate: number;
    commission: number;
}

export interface CommissionFilters {
    startDate?: string;
    endDate?: string;
    userId?: string;
}
