export interface DashboardKPIs {
    totalCustomers: number;
    totalOpenAmount: number;
    activeNegotiations: number;
    recoveredThisMonth: number;
    recoveredLastMonth: number;
    recoveryGrowth: number;
}

export interface MonthlyRecovery {
    month: string;
    recovered: number;
    negotiations: number;
}

export interface DashboardFilters {
    managerId?: string;
}
