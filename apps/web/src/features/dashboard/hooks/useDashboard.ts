import { useState, useEffect, useMemo } from 'react';
import { DashboardKPIs, DashboardFilters } from '../types';
import { dashboardService } from '../services/dashboard.service';

export function useDashboard(filters?: DashboardFilters) {
    const [debtors, setDebtors] = useState<any[]>([]);
    const [negotiations, setNegotiations] = useState<any[]>([]);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        Promise.all([dashboardService.getDebtors(), dashboardService.getNegotiations()])
            .then(([d, n]) => {
                setDebtors(d);
                setNegotiations(n);
            })
            .catch(() => {})
            .finally(() => setIsLoading(false));
    }, []);

    const filteredDebtors = useMemo(() => {
        if (!filters?.managerId || filters.managerId === 'all') return debtors;
        return debtors.filter((d: any) => d.createdBy === filters.managerId);
    }, [debtors, filters?.managerId]);

    const filteredNegotiations = useMemo(() => {
        if (!filters?.managerId || filters.managerId === 'all') return negotiations;
        const ids = new Set(filteredDebtors.map((d: any) => d.id));
        return negotiations.filter((n: any) => ids.has(n.debtorId));
    }, [negotiations, filteredDebtors, filters?.managerId]);

    const kpis = useMemo((): DashboardKPIs => {
        const active = filteredDebtors.filter((d: any) => d.status === 'ativo' || d.status === 'em_negociacao');
        const totalDebt = active.reduce((sum: number, d: any) => {
            if (d.installments?.length > 0) {
                return sum + d.installments.reduce((a: number, i: any) => a + i.valor, 0);
            }
            return sum + d.debtAmount;
        }, 0);
        const activeNegotiations = filteredNegotiations.filter(
            (n: any) => n.status === 'em_negociacao' || n.status === 'acordado',
        ).length;
        const now = new Date();
        const recoveredThisMonth = filteredNegotiations
            .filter((n: any) => {
                if (!n.amountRecovered) return false;
                const d = new Date(n.updatedAt);
                return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
            })
            .reduce((sum: number, n: any) => sum + (n.amountRecovered ?? 0), 0);
        return { totalDebtors: active.length, totalDebt, activeNegotiations, recoveredThisMonth };
    }, [filteredDebtors, filteredNegotiations]);

    return { debtors: filteredDebtors, negotiations: filteredNegotiations, kpis, isLoading };
}
