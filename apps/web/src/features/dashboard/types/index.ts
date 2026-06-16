export interface DashboardKPIs {
    totalDebtors: number;
    totalDebt: number;
    activeNegotiations: number;
    recoveredThisMonth: number;
}

export interface MonthlyRecovery {
    month: string;
    recovered: number;
    negotiations: number;
}

export interface DashboardFilters {
    managerId?: string;
}
