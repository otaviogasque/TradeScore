export type DebtorStatus = 'ativo' | 'em_negociacao' | 'acordado' | 'quitado' | 'inativo';

export interface DebtorFilters {
    status?: string[];
    produtos?: string[];
    paises?: string[];
    etiquetas?: string[];
    valorMin?: string;
    valorMax?: string;
    dataInicio?: string;
    dataFim?: string;
    periodoInadimplencia?: string;
    search?: string;
}

export interface DebtorStats {
    total: number;
    totalDebt: number;
    averageDaysOverdue: number;
}