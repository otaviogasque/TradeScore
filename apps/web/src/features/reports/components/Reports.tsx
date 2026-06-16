'use client';

import { useEffect, useState } from 'react';
import { User } from '@/types';
import { useReports } from '@/features/reports/hooks/useReports';
import { formatCurrency } from '@/utils/formatters';
import { BarChart2, Users, TrendingUp, DollarSign, Calendar } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts';

interface ReportsProps {
    currentUser: User;
}

const STATUS_LABELS: Record<string, string> = {
    ativo: 'Inadimplente',
    em_negociacao: 'Em Negociação',
    acordado: 'Parcialmente Pago',
    quitado: 'Adimplente',
    inativo: 'Inativo',
    pendente: 'Pendente',
    em_andamento: 'Em Andamento',
    cancelado: 'Cancelado',
    concluido: 'Concluído',
};

const STATUS_COLORS = ['#3b82f6', '#f59e0b', '#10b981', '#6366f1', '#ef4444'];

export function Reports({ currentUser }: ReportsProps) {
    const { summary, debtorsByStatus, negotiationsByStatus, isLoading, fetchAll } = useReports();
    const [startDate, setStartDate] = useState(() => {
        const d = new Date();
        d.setMonth(d.getMonth() - 3);
        return d.toISOString().split('T')[0];
    });
    const [endDate, setEndDate] = useState(() => new Date().toISOString().split('T')[0]);

    useEffect(() => {
        fetchAll();
    }, []);

    if (isLoading && !summary) {
        return (
            <div className="flex items-center justify-center h-64">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
            </div>
        );
    }

    const debtorsChartData = debtorsByStatus.map((item: any) => ({
        name: STATUS_LABELS[item.status] ?? item.status,
        total: item.count,
    }));

    const negotiationsChartData = negotiationsByStatus.map((item: any) => ({
        name: STATUS_LABELS[item.status] ?? item.status,
        total: item.count,
        valor: item.proposedAmount ? Number(item.proposedAmount) : 0,
    }));

    return (
        <div className="p-6 space-y-6">
            <div className="flex items-center gap-3 mb-2">
                <BarChart2 className="w-6 h-6 text-blue-600" />
                <h1 className="text-2xl font-bold text-gray-900">Relatórios</h1>
            </div>

            {/* KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white rounded-lg border border-gray-200 p-5">
                    <div className="flex items-center gap-3 mb-2">
                        <Users className="w-5 h-5 text-blue-500" />
                        <span className="text-sm text-gray-500">Total Inadimplentes</span>
                    </div>
                    <p className="text-2xl font-bold text-gray-900">{summary?.totalDebtors ?? 0}</p>
                </div>
                <div className="bg-white rounded-lg border border-gray-200 p-5">
                    <div className="flex items-center gap-3 mb-2">
                        <TrendingUp className="w-5 h-5 text-yellow-500" />
                        <span className="text-sm text-gray-500">Negociações Ativas</span>
                    </div>
                    <p className="text-2xl font-bold text-gray-900">{summary?.totalNegotiations ?? 0}</p>
                </div>
                <div className="bg-white rounded-lg border border-gray-200 p-5">
                    <div className="flex items-center gap-3 mb-2">
                        <DollarSign className="w-5 h-5 text-green-500" />
                        <span className="text-sm text-gray-500">Valor Recuperado</span>
                    </div>
                    <p className="text-2xl font-bold text-gray-900">
                        {formatCurrency(summary?.amountRecovered ? Number(summary.amountRecovered) : 0)}
                    </p>
                </div>
                <div className="bg-white rounded-lg border border-gray-200 p-5">
                    <div className="flex items-center gap-3 mb-2">
                        <DollarSign className="w-5 h-5 text-indigo-500" />
                        <span className="text-sm text-gray-500">Valor Negociado</span>
                    </div>
                    <p className="text-2xl font-bold text-gray-900">
                        {formatCurrency(summary?.totalProposed ? Number(summary.totalProposed) : 0)}
                    </p>
                </div>
            </div>

            {/* Charts */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white rounded-lg border border-gray-200 p-5">
                    <h2 className="text-sm font-semibold text-gray-700 mb-4">Inadimplentes por Status</h2>
                    {debtorsChartData.length > 0 ? (
                        <ResponsiveContainer width="100%" height={220}>
                            <BarChart data={debtorsChartData} margin={{ top: 0, right: 10, left: 0, bottom: 20 }}>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                                <XAxis dataKey="name" tick={{ fontSize: 11 }} angle={-20} textAnchor="end" />
                                <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                                <Tooltip />
                                <Bar dataKey="total" name="Total" radius={[4, 4, 0, 0]}>
                                    {debtorsChartData.map((_: any, index: number) => (
                                        <Cell key={index} fill={STATUS_COLORS[index % STATUS_COLORS.length]} />
                                    ))}
                                </Bar>
                            </BarChart>
                        </ResponsiveContainer>
                    ) : (
                        <p className="text-center text-gray-400 py-10">Nenhum dado disponível</p>
                    )}
                </div>

                <div className="bg-white rounded-lg border border-gray-200 p-5">
                    <h2 className="text-sm font-semibold text-gray-700 mb-4">Negociações por Status</h2>
                    {negotiationsChartData.length > 0 ? (
                        <ResponsiveContainer width="100%" height={220}>
                            <BarChart data={negotiationsChartData} margin={{ top: 0, right: 10, left: 0, bottom: 20 }}>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                                <XAxis dataKey="name" tick={{ fontSize: 11 }} angle={-20} textAnchor="end" />
                                <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                                <Tooltip formatter={(val: any) => val.toLocaleString('pt-BR')} />
                                <Bar dataKey="total" name="Total" radius={[4, 4, 0, 0]}>
                                    {negotiationsChartData.map((_: any, index: number) => (
                                        <Cell key={index} fill={STATUS_COLORS[index % STATUS_COLORS.length]} />
                                    ))}
                                </Bar>
                            </BarChart>
                        </ResponsiveContainer>
                    ) : (
                        <p className="text-center text-gray-400 py-10">Nenhum dado disponível</p>
                    )}
                </div>
            </div>
        </div>
    );
}
