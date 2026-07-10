import { useState } from 'react';
import { reportsService } from '@/features/reports/services/reports.service';
import { ReportSummary, FinancialTitlesByStatus, NegotiationsByStatus, NegotiationsByPeriod } from '../types';

export function useReports() {
    const [summary, setSummary] = useState<ReportSummary | null>(null);
    const [financialTitlesByStatus, setFinancialTitlesByStatus] = useState<FinancialTitlesByStatus[]>([]);
    const [negotiationsByStatus, setNegotiationsByStatus] = useState<NegotiationsByStatus[]>([]);
    const [negotiationsByPeriod, setNegotiationsByPeriod] = useState<NegotiationsByPeriod[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const fetchNegotiationsByPeriod = async (startDate: string, endDate: string) => {
        const data = await reportsService.getNegotiationsByPeriod(startDate, endDate);
        setNegotiationsByPeriod(data);
        return data;
    };

    const fetchAll = async () => {
        setIsLoading(true);
        setError(null);
        try {
            const [summaryData, financialTitlesData, negotiationsData] = await Promise.all([
                reportsService.getSummary(),
                reportsService.getFinancialTitlesByStatus(),
                reportsService.getNegotiationsByStatus(),
            ]);
            setSummary(summaryData);
            setFinancialTitlesByStatus(financialTitlesData);
            setNegotiationsByStatus(negotiationsData);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Erro ao carregar relatórios');
        } finally {
            setIsLoading(false);
        }
    };

    return {
        summary,
        financialTitlesByStatus,
        negotiationsByStatus,
        negotiationsByPeriod,
        isLoading,
        error,
        fetchNegotiationsByPeriod,
        fetchAll,
    };
}
