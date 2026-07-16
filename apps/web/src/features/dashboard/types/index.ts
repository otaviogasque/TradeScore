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

export interface ChartDataPoint {
    month: string;
    inadimplencia: number;
    recuperado: number;
}

export interface StatusDistributionItem {
    name: string;
    value: number;
    color: string;
}

export interface DashboardStats {
    kpis: DashboardKPIs;
    chartData: ChartDataPoint[];
    statusDistribution: StatusDistributionItem[];
}
