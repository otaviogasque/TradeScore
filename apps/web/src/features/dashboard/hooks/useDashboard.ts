import { useState, useEffect } from 'react';
import { DashboardKPIs, DashboardFilters, ChartDataPoint, StatusDistributionItem } from '../types';
import { dashboardService } from '../services/dashboard.service';

const EMPTY_KPIS: DashboardKPIs = {
    totalCustomers: 0,
    totalOpenAmount: 0,
    activeNegotiations: 0,
    recoveredThisMonth: 0,
    recoveredLastMonth: 0,
    recoveryGrowth: 0,
};

// Os KPIs/gráficos são agregados no backend (ver GetDashboardStatsUseCase) —
// este hook só busca e expõe o resultado, sem recalcular nada sobre listas
// paginadas de clientes/negociações no cliente.
export function useDashboard(filters?: DashboardFilters) {
    const [kpis, setKpis] = useState<DashboardKPIs>(EMPTY_KPIS);
    const [chartData, setChartData] = useState<ChartDataPoint[]>([]);
    const [statusDistribution, setStatusDistribution] = useState<StatusDistributionItem[]>([]);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        setIsLoading(true);
        dashboardService.getStats(filters?.managerId)
            .then((stats) => {
                setKpis(stats.kpis);
                setChartData(stats.chartData);
                setStatusDistribution(stats.statusDistribution);
            })
            .catch(() => {})
            .finally(() => setIsLoading(false));
    }, [filters?.managerId]);

    return {
        kpis,
        chartData,
        statusDistribution,
        isLoading,
    };
}
