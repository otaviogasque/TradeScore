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
    // Sem isto, qualquer falha na requisição ficava indistinguível de "base
    // vazia": o catch silencioso deixava EMPTY_KPIS na tela e o dashboard
    // exibia zeros como se fossem o número real. Erro visível é melhor que
    // número errado, sobretudo num painel financeiro.
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        setIsLoading(true);
        setError(null);
        dashboardService.getStats(filters?.managerId)
            .then((stats) => {
                setKpis(stats.kpis);
                setChartData(stats.chartData);
                setStatusDistribution(stats.statusDistribution);
            })
            .catch((err: unknown) => {
                setKpis(EMPTY_KPIS);
                setChartData([]);
                setStatusDistribution([]);
                setError(err instanceof Error ? err.message : 'Falha ao carregar os indicadores.');
                // Mantém o motivo técnico no console pra quem está depurando —
                // a mensagem da tela é a traduzida pelo interceptor do axios.
                console.error('[dashboard] falha ao carregar indicadores:', err);
            })
            .finally(() => setIsLoading(false));
    }, [filters?.managerId]);

    return {
        kpis,
        chartData,
        statusDistribution,
        isLoading,
        error,
    };
}
