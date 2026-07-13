export interface ReportSummary {
    totalCustomers: number;
    totalNegotiations: number;
    totalPayments: number;
    amountRecovered: number;
    totalProposed: number;
}

// Status traduzido de FinancialTitle (6 valores) — não confundir com o
// CustomerStatus (ativo/em_negociacao/quitado/inativo, 4 valores) usado no
// módulo customers. São agregados diferentes.
export type FinancialTitleReportStatus =
    | 'aberto'
    | 'em_negociacao'
    | 'parcialmente_pago'
    | 'pago'
    | 'distrato'
    | 'cancelado';

export interface FinancialTitlesByStatus {
    status: FinancialTitleReportStatus;
    count: number;
}

export type NegotiationReportStatus = 'pendente' | 'em_andamento' | 'acordado' | 'cancelado' | 'concluido';

export interface NegotiationsByStatus {
    status: NegotiationReportStatus;
    count: number;
    proposedAmount: number;
    amountRecovered: number;
}

export interface NegotiationsByPeriod {
    id: string;
    status: NegotiationReportStatus;
    proposedAmount: number;
    amountRecovered: number;
    createdAt: string;
}

export interface ReportFilters {
    startDate?: string;
    endDate?: string;
}
