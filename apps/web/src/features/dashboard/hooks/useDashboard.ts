import { useState, useEffect, useMemo } from 'react';
import { DashboardKPIs, DashboardFilters } from '../types';
import { dashboardService } from '../services/dashboard.service';
import { Customer, CustomerStatus } from '@/features/customers/types/customer.types';
import { Negotiation } from '@/features/negotiations/types/negotiation.types';

const ACTIVE_CUSTOMER_STATUSES: CustomerStatus[] = ['ativo', 'em_negociacao'];
const ACTIVE_NEGOTIATION_STATUSES = ['em_andamento', 'acordado'];

function sumRecoveredInMonth(negotiations: Negotiation[], month: number, year: number): number {
    return negotiations
        .filter((n) => {
            if (!n.amountRecovered) return false;
            const d = new Date(n.updatedAt);
            return d.getMonth() === month && d.getFullYear() === year;
        })
        .reduce((sum, n) => sum + (n.amountRecovered ?? 0), 0);
}

// Única fonte de cálculo das métricas do dashboard — antes Dashboard.tsx
// duplicava essa lógica de forma divergente (updatedAt vs createdAt,
// installments recalculados vs totalDebt, etc.).
export function useDashboard(filters?: DashboardFilters) {
    const [customers, setCustomers] = useState<Customer[]>([]);
    const [negotiations, setNegotiations] = useState<Negotiation[]>([]);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        Promise.all([dashboardService.getCustomers(), dashboardService.getNegotiations()])
            .then(([c, n]) => {
                setCustomers(c);
                setNegotiations(n);
            })
            .catch(() => {})
            .finally(() => setIsLoading(false));
    }, []);

    const filteredCustomers = useMemo(() => {
        if (!filters?.managerId || filters.managerId === 'all') return customers;
        return customers.filter((c) => c.createdById === filters.managerId);
    }, [customers, filters?.managerId]);

    const filteredNegotiations = useMemo(() => {
        if (!filters?.managerId || filters.managerId === 'all') return negotiations;
        const ids = new Set(filteredCustomers.map((c) => c.id));
        return negotiations.filter((n) => ids.has(n.customerId));
    }, [negotiations, filteredCustomers, filters?.managerId]);

    const activeCustomers = useMemo(
        () => filteredCustomers.filter((c) => ACTIVE_CUSTOMER_STATUSES.includes(c.status)),
        [filteredCustomers],
    );

    const kpis = useMemo((): DashboardKPIs => {
        const totalOpenAmount = activeCustomers.reduce((sum, c) => sum + c.openAmount, 0);
        const activeNegotiations = filteredNegotiations.filter((n) =>
            ACTIVE_NEGOTIATION_STATUSES.includes(n.status),
        ).length;

        const now = new Date();
        const lastMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        const recoveredThisMonth = sumRecoveredInMonth(filteredNegotiations, now.getMonth(), now.getFullYear());
        const recoveredLastMonth = sumRecoveredInMonth(
            filteredNegotiations,
            lastMonthDate.getMonth(),
            lastMonthDate.getFullYear(),
        );
        const recoveryGrowth =
            recoveredLastMonth > 0 ? ((recoveredThisMonth - recoveredLastMonth) / recoveredLastMonth) * 100 : 0;

        return {
            totalCustomers: activeCustomers.length,
            totalOpenAmount,
            activeNegotiations,
            recoveredThisMonth,
            recoveredLastMonth,
            recoveryGrowth,
        };
    }, [activeCustomers, filteredNegotiations]);

    // Aproximação: sem um "debtDate" por cliente (removido do domínio), usamos
    // oldestOverdueDueDate como proxy de "desde quando" o cliente está em
    // aberto — clientes sem nenhuma parcela OVERDUE ainda (ex.: só em
    // negociação) entram em todos os meses, por falta de um marco temporal melhor.
    const chartData = useMemo(() => {
        const months: { month: string; inadimplencia: number; recuperado: number }[] = [];
        const currentDate = new Date();

        for (let i = 5; i >= 0; i--) {
            const date = new Date(currentDate.getFullYear(), currentDate.getMonth() - i, 1);
            const monthName = date.toLocaleDateString('pt-BR', { month: 'short' });
            const monthYear = `${monthName}/${date.getFullYear().toString().slice(-2)}`;

            const monthDebt = activeCustomers
                .filter((c) => !c.oldestOverdueDueDate || new Date(c.oldestOverdueDueDate) <= date)
                .reduce((sum, c) => sum + c.openAmount, 0);

            const monthRecovered = sumRecoveredInMonth(filteredNegotiations, date.getMonth(), date.getFullYear());

            months.push({ month: monthYear, inadimplencia: monthDebt / 1000, recuperado: monthRecovered / 1000 });
        }

        return months;
    }, [activeCustomers, filteredNegotiations]);

    const statusDistribution = useMemo(() => {
        const distribution: Record<CustomerStatus, number> = {
            ativo: 0,
            em_negociacao: 0,
            quitado: 0,
            inativo: 0,
        };

        filteredCustomers.forEach((c) => {
            distribution[c.status]++;
        });

        return [
            { name: 'Inadimplente', value: distribution.ativo, color: '#ef4444' },
            { name: 'Em Negociação', value: distribution.em_negociacao, color: '#f59e0b' },
            { name: 'Adimplente', value: distribution.quitado, color: '#10b981' },
            { name: 'Inativo', value: distribution.inativo, color: '#6b7280' },
        ];
    }, [filteredCustomers]);

    return {
        customers: filteredCustomers,
        negotiations: filteredNegotiations,
        kpis,
        chartData,
        statusDistribution,
        isLoading,
    };
}
