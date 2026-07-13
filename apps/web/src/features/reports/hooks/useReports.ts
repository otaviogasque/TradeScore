import { useState } from 'react';
import { reportsService } from '@/features/reports/services/reports.service';

export function useReports() {
    const [summary, setSummary] = useState<any>(null);
    const [debtorsByStatus, setDebtorsByStatus] = useState<any[]>([]);
    const [negotiationsByStatus, setNegotiationsByStatus] = useState<any[]>([]);
    const [negotiationsByPeriod, setNegotiationsByPeriod] = useState<any[]>([]);
    const [biConfig, setBiConfig] = useState<{ url: string; embedType: 'iframe' | 'link' } | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const fetchBiConfig = async () => {
        const data = await reportsService.getBiConfig();
        setBiConfig(data);
        return data;
    };

    const fetchNegotiationsByPeriod = async (startDate: string, endDate: string) => {
        const data = await reportsService.getNegotiationsByPeriod(startDate, endDate);
        setNegotiationsByPeriod(data);
        return data;
    };

    const fetchAll = async () => {
        setIsLoading(true);
        setError(null);
        try {
            const [summaryData, debtorsData, negotiationsData] = await Promise.all([
                reportsService.getSummary(),
                reportsService.getDebtorsByStatus(),
                reportsService.getNegotiationsByStatus(),
            ]);
            setSummary(summaryData);
            setDebtorsByStatus(debtorsData);
            setNegotiationsByStatus(negotiationsData);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Erro ao carregar relatórios');
        } finally {
            setIsLoading(false);
        }
    };

    return {
        summary,
        debtorsByStatus,
        negotiationsByStatus,
        negotiationsByPeriod,
        biConfig,
        isLoading,
        error,
        fetchNegotiationsByPeriod,
        fetchBiConfig,
        fetchAll,
    };
}
