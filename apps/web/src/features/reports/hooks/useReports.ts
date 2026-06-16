import { useState } from 'react';
import { reportsService } from '@/features/reports/services/reports.service';

export function useReports() {
    const [summary, setSummary] = useState<any>(null);
    const [debtorsByStatus, setDebtorsByStatus] = useState<any[]>([]);
    const [negotiationsByStatus, setNegotiationsByStatus] = useState<any[]>([]);
    const [negotiationsByPeriod, setNegotiationsByPeriod] = useState<any[]>([]);
    const [isLoading, setIsLoading] = useState(false);

    const fetchSummary = async () => {
        setIsLoading(true);
        try {
            const data = await reportsService.getSummary();
            setSummary(data);
            return data;
        } finally {
            setIsLoading(false);
        }
    };

    const fetchDebtorsByStatus = async () => {
        const data = await reportsService.getDebtorsByStatus();
        setDebtorsByStatus(data);
        return data;
    };

    const fetchNegotiationsByStatus = async () => {
        const data = await reportsService.getNegotiationsByStatus();
        setNegotiationsByStatus(data);
        return data;
    };

    const fetchNegotiationsByPeriod = async (startDate: string, endDate: string) => {
        const data = await reportsService.getNegotiationsByPeriod(startDate, endDate);
        setNegotiationsByPeriod(data);
        return data;
    };

    const fetchAll = async () => {
        setIsLoading(true);
        try {
            await Promise.all([
                fetchSummary(),
                fetchDebtorsByStatus(),
                fetchNegotiationsByStatus(),
            ]);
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
        fetchSummary,
        fetchDebtorsByStatus,
        fetchNegotiationsByStatus,
        fetchNegotiationsByPeriod,
        fetchAll,
    };
}
