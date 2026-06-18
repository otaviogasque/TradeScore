export interface ReportSummary {
    totalDebtors: number;
    activeNegotiations: number;
    amountRecovered: number;
    totalProposed: number;
}

export interface DebtorsByStatus {
    status: string;
    count: number;
}

export interface NegotiationsByStatus {
    status: string;
    count: number;
    proposedAmount: number;
    amountRecovered: number;
}

export interface NegotiationsByPeriod {
    id: string;
    status: string;
    proposedAmount: number;
    amountRecovered: number;
    createdAt: string;
}

export interface ReportFilters {
    startDate?: string;
    endDate?: string;
}
