import { useState } from 'react';
import { reportsService } from '@/features/reports/services/reports.service';

export function useReports() {
    const [summary, setSummary] = useState<any>(null);
    const [debtorsByStatus, setDebtorsByStatus] = useState<any[]>([]);
    const [negotiationsByStatus, setNegotiationsByStatus] = useState<any[]>([]);
    const [negotiationsByPeriod, setNegotiationsByPeriod] = useState<any[]>([]);
    const [isLoading, setIsLoading] = useState(false);

    const fetchNegotiationsByPeriod = async (startDate: string, endDate: string) => {
        const data = await reportsService.getNegotiationsByPeriod(startDate, endDate);
        setNegotiationsByPeriod(data);
        return data;
    };

    const fetchAll = async () => {
        setIsLoading(true);
        try {
            const [summaryData, debtorsData, negotiationsData] = await Promise.all([
                reportsService.getSummary(),
                reportsService.getDebtorsByStatus(),
                reportsService.getNegotiationsByStatus(),
            ]);
            setSummary(summaryData);
            setDebtorsByStatus(debtorsData);
            setNegotiationsByStatus(negotiationsData);
        } catch {
            // silently fail — charts will show empty state
        } finally {
            setIsLoading(false);
        }
    };

    return {
        summary,
        debtorsByStatus,
        negotiationsByStatus,
        negotiationsByPeriod,
        isLoading,
        fetchNegotiationsByPeriod,
        fetchAll,
    };
}
