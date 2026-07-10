'use client';

import { useEffect, useState } from 'react';
import { User } from '@/types';
import { useReports } from '@/features/reports/hooks/useReports';
import { formatCurrency } from '@/lib/utils/formatters';
import { BarChart2, Users, TrendingUp, DollarSign, Download, ExternalLink, PlugZap } from 'lucide-react';
import {
    BarChart, Bar, LineChart, Line, PieChart, Pie, Cell,
    XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from 'recharts';

interface ReportsProps {
    currentUser: User;
}

const FINANCIAL_TITLE_STATUS_LABELS: Record<string, string> = {
    aberto: 'Aberto',
    em_negociacao: 'Em Negociação',
    parcialmente_pago: 'Parcialmente Pago',
    pago: 'Pago',
    distrato: 'Distrato',
    cancelado: 'Cancelado',
};

const NEGOTIATION_STATUS_LABELS: Record<string, string> = {
    pendente: 'Pendente',
    em_andamento: 'Em Andamento',
    acordado: 'Acordado',
    cancelado: 'Cancelado',
    concluido: 'Concluído',
};

const PIE_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#6366f1'];

// ── BI Configuration ─────────────────────────────────────────────────────────
// Set NEXT_PUBLIC_BI_URL in .env to activate the BI embed.
// Set NEXT_PUBLIC_BI_TYPE to "iframe" (default) or "link" to open externally.
const BI_URL = process.env.NEXT_PUBLIC_BI_URL ?? '';
const BI_TYPE = (process.env.NEXT_PUBLIC_BI_EMBED_TYPE ?? 'iframe') as 'iframe' | 'link';
// ─────────────────────────────────────────────────────────────────────────────

type Tab = 'bi' | 'internal';

function MetricBar({ label, value, color }: { label: string; value: number; color: string }) {
    return (
        <div className="bg-white rounded-lg border border-gray-200 p-5">
            <div className="flex flex-col gap-2">
                <p className="text-sm text-gray-500">{label}</p>
                <p className="text-lg font-bold" style={{ color }}>{value.toFixed(1)}%</p>
                <div className="bg-gray-200 h-2 rounded-full w-full">
                    <div
                        className="h-2 rounded-full transition-all"
                        style={{ width: `${Math.min(value, 100)}%`, backgroundColor: color }}
                    />
                </div>
            </div>
        </div>
    );
}

function BiPlaceholder() {
    return (
        <div className="flex flex-col items-center justify-center py-24 px-6 text-center bg-white rounded-lg border-2 border-dashed border-gray-200">
            <div className="w-16 h-16 bg-blue-50 rounded-full flex items-center justify-center mb-4">
                <PlugZap className="w-8 h-8 text-blue-500" />
            </div>
            <h2 className="text-lg font-semibold text-gray-900 mb-2">Integração com BI pendente</h2>
            <p className="text-sm text-gray-500 max-w-md mb-6">
                Quando a URL do sistema de BI estiver disponível, configure a variável de ambiente abaixo
                e o painel será exibido automaticamente aqui.
            </p>
            <div className="bg-gray-50 border border-gray-200 rounded-lg px-5 py-3 text-left w-full max-w-md">
                <p className="text-xs text-gray-400 mb-1 font-mono">apps/web/.env</p>
                <code className="text-sm text-gray-700 font-mono block">
                    NEXT_PUBLIC_BI_URL=https://seu-bi.empresa.com/embed/dashboard<br />
                    NEXT_PUBLIC_BI_EMBED_TYPE=iframe
                    <span className="text-gray-400"> # ou "link"</span>
                </code>
            </div>
            <p className="text-xs text-gray-400 mt-4">
                Tipos suportados: <strong>iframe</strong> (embed inline) · <strong>link</strong> (abre em nova aba)
            </p>
        </div>
    );
}

function BiEmbed() {
    if (BI_TYPE === 'link') {
        return (
            <div className="flex flex-col items-center justify-center py-24 bg-white rounded-lg border border-gray-200 gap-4">
                <BarChart2 className="w-10 h-10 text-blue-500" />
                <p className="text-gray-700 font-medium">Dashboard BI configurado</p>
                <a
                    href={BI_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2 px-5 py-2.5 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700 transition-colors"
                >
                    <ExternalLink className="w-4 h-4" />
                    Abrir Dashboard BI
                </a>
            </div>
        );
    }

    return (
        <div className="bg-white rounded-lg border border-gray-200 overflow-hidden" style={{ height: '75vh' }}>
            <iframe
                src={BI_URL}
                className="w-full h-full border-0"
                title="Dashboard BI"
                allowFullScreen
            />
        </div>
    );
}

export function Reports({ currentUser }: ReportsProps) {
    const [activeTab, setActiveTab] = useState<Tab>('bi');
    const { summary, financialTitlesByStatus, negotiationsByStatus, isLoading, fetchAll } = useReports();

    useEffect(() => {
        if (currentUser.role === 'operador') return;
        if (activeTab === 'internal') fetchAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [activeTab]);

    if (currentUser.role === 'operador') {
        return (
            <div className="flex items-center justify-center h-64 text-gray-500">
                Sem permissão para acessar relatórios.
            </div>
        );
    }

    const totalCustomers = summary?.totalCustomers ?? 0;
    const totalNegotiations = summary?.totalNegotiations ?? 0;
    const amountRecovered = summary?.amountRecovered ? Number(summary.amountRecovered) : 0;
    const totalProposed = summary?.totalProposed ? Number(summary.totalProposed) : 0;
    const saldoARecuperar = Math.max(totalProposed - amountRecovered, 0);

    const taxaRecuperacao = totalProposed > 0 ? (amountRecovered / totalProposed) * 100 : 0;
    const totalTitlesCount = financialTitlesByStatus.reduce((acc, item) => acc + item.count, 0);
    const pagoCount = financialTitlesByStatus.find((item) => item.status === 'pago')?.count ?? 0;
    const taxaConversao = totalTitlesCount > 0 ? (pagoCount / totalTitlesCount) * 100 : 0;
    const abertoCount = financialTitlesByStatus.find((item) => item.status === 'aberto')?.count ?? 0;
    const taxaInadimplencia = totalTitlesCount > 0 ? (abertoCount / totalTitlesCount) * 100 : 0;

    const financialTitlesChartData = financialTitlesByStatus.map((item) => ({
        name: FINANCIAL_TITLE_STATUS_LABELS[item.status] ?? item.status,
        total: item.count,
    }));

    const negotiationsChartData = negotiationsByStatus.map((item) => ({
        name: NEGOTIATION_STATUS_LABELS[item.status] ?? item.status,
        total: item.count,
        valor: item.proposedAmount ? Number(item.proposedAmount) : 0,
    }));

    const pieData = financialTitlesByStatus.map((item) => ({
        name: FINANCIAL_TITLE_STATUS_LABELS[item.status] ?? item.status,
        value: item.count,
    }));

    return (
        <div className="p-6 space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div className="flex flex-col gap-1">
                    <div className="flex items-center gap-3">
                        <BarChart2 className="w-6 h-6 text-blue-600" />
                        <h1 className="text-2xl font-bold text-gray-900">Relatórios e Análises</h1>
                    </div>
                    <p className="text-sm text-gray-500 ml-9">Acompanhe métricas e indicadores de performance</p>
                </div>
                {activeTab === 'internal' && (
                    <button className="flex items-center gap-2 px-4 py-2 border border-gray-300 rounded-lg text-sm text-gray-700 hover:bg-gray-50 transition-colors">
                        <Download className="w-4 h-4" />
                        Exportar
                    </button>
                )}
            </div>

            {/* Tabs */}
            <div className="flex gap-1 bg-gray-100 p-1 rounded-lg w-fit">
                <button
                    onClick={() => setActiveTab('bi')}
                    className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                        activeTab === 'bi'
                            ? 'bg-white text-gray-900 shadow-sm'
                            : 'text-gray-500 hover:text-gray-700'
                    }`}
                >
                    <PlugZap className="w-4 h-4" />
                    Dashboard BI
                    {BI_URL && (
                        <span className="w-2 h-2 rounded-full bg-green-500" title="BI configurado" />
                    )}
                </button>
                <button
                    onClick={() => setActiveTab('internal')}
                    className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                        activeTab === 'internal'
                            ? 'bg-white text-gray-900 shadow-sm'
                            : 'text-gray-500 hover:text-gray-700'
                    }`}
                >
                    <BarChart2 className="w-4 h-4" />
                    Relatórios Internos
                </button>
            </div>

            {/* ── BI Tab ─────────────────────────────────────────────────────── */}
            {activeTab === 'bi' && (
                BI_URL ? <BiEmbed /> : <BiPlaceholder />
            )}

            {/* ── Internal Reports Tab ───────────────────────────────────────── */}
            {activeTab === 'internal' && (
                <>
                    {isLoading && !summary ? (
                        <div className="flex items-center justify-center h-64">
                            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
                        </div>
                    ) : (
                        <>
                            {/* KPI Cards */}
                            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                                <div className="bg-white rounded-lg border border-gray-200 p-5">
                                    <div className="flex items-center gap-3 mb-2">
                                        <Users className="w-5 h-5 text-red-500" />
                                        <span className="text-sm text-gray-500">Total Inadimplentes</span>
                                    </div>
                                    <p className="text-2xl font-bold text-red-500">{totalCustomers}</p>
                                </div>
                                <div className="bg-white rounded-lg border border-gray-200 p-5">
                                    <div className="flex items-center gap-3 mb-2">
                                        <DollarSign className="w-5 h-5 text-orange-500" />
                                        <span className="text-sm text-gray-500">Valor Total Devido</span>
                                    </div>
                                    <p className="text-2xl font-bold text-orange-500">{formatCurrency(totalProposed)}</p>
                                </div>
                                <div className="bg-white rounded-lg border border-gray-200 p-5">
                                    <div className="flex items-center gap-3 mb-2">
                                        <DollarSign className="w-5 h-5 text-green-500" />
                                        <span className="text-sm text-gray-500">Valor Recuperado</span>
                                    </div>
                                    <p className="text-2xl font-bold text-green-600">{formatCurrency(amountRecovered)}</p>
                                </div>
                                <div className="bg-white rounded-lg border border-gray-200 p-5">
                                    <div className="flex items-center gap-3 mb-2">
                                        <TrendingUp className="w-5 h-5 text-blue-500" />
                                        <span className="text-sm text-gray-500">Negociações Ativas</span>
                                    </div>
                                    <p className="text-2xl font-bold text-blue-600">{totalNegotiations}</p>
                                </div>
                            </div>

                            {/* Metric Bars */}
                            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                                <MetricBar label="Taxa de Recuperação" value={taxaRecuperacao} color="#00a63e" />
                                <MetricBar label="Taxa de Conversão" value={taxaConversao} color="#155dfc" />
                                <MetricBar label="Taxa de Inadimplência" value={taxaInadimplencia} color="#e7000b" />
                            </div>

                            {/* Charts */}
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                                <div className="bg-white rounded-lg border border-gray-200 p-5">
                                    <h2 className="text-base font-semibold text-gray-900 mb-4">Títulos por Status</h2>
                                    {financialTitlesChartData.length > 0 ? (
                                        <ResponsiveContainer width="100%" height={240}>
                                            <BarChart data={financialTitlesChartData} margin={{ top: 0, right: 10, left: 0, bottom: 20 }}>
                                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#ccc" />
                                                <XAxis dataKey="name" tick={{ fontSize: 11 }} angle={-20} textAnchor="end" />
                                                <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                                                <Tooltip />
                                                <Bar dataKey="total" name="Total" radius={[4, 4, 0, 0]} fill="#10b981" />
                                            </BarChart>
                                        </ResponsiveContainer>
                                    ) : (
                                        <p className="text-center text-gray-400 py-10">Nenhum dado disponível</p>
                                    )}
                                </div>

                                <div className="bg-white rounded-lg border border-gray-200 p-5">
                                    <h2 className="text-base font-semibold text-gray-900 mb-4">Negociações por Status</h2>
                                    {negotiationsChartData.length > 0 ? (
                                        <ResponsiveContainer width="100%" height={240}>
                                            <BarChart data={negotiationsChartData} margin={{ top: 0, right: 10, left: 0, bottom: 20 }}>
                                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#ccc" />
                                                <XAxis dataKey="name" tick={{ fontSize: 11 }} angle={-20} textAnchor="end" />
                                                <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                                                <Tooltip formatter={(val: any) => val.toLocaleString('pt-BR')} />
                                                <Bar dataKey="total" name="Total" radius={[4, 4, 0, 0]} fill="#f59e0b" />
                                            </BarChart>
                                        </ResponsiveContainer>
                                    ) : (
                                        <p className="text-center text-gray-400 py-10">Nenhum dado disponível</p>
                                    )}
                                </div>

                                <div className="bg-white rounded-lg border border-gray-200 p-5">
                                    <h2 className="text-base font-semibold text-gray-900 mb-4">Distribuição por Status</h2>
                                    {pieData.length > 0 ? (
                                        <ResponsiveContainer width="100%" height={240}>
                                            <PieChart>
                                                <Pie
                                                    data={pieData}
                                                    cx="50%"
                                                    cy="50%"
                                                    outerRadius={80}
                                                    dataKey="value"
                                                    label={({ name, percent }) => `${name}: ${((percent ?? 0) * 100).toFixed(0)}%`}
                                                    labelLine={false}
                                                >
                                                    {pieData.map((_: any, index: number) => (
                                                        <Cell key={`cell-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                                                    ))}
                                                </Pie>
                                                <Tooltip />
                                            </PieChart>
                                        </ResponsiveContainer>
                                    ) : (
                                        <p className="text-center text-gray-400 py-10">Nenhum dado disponível</p>
                                    )}
                                </div>

                                <div className="bg-white rounded-lg border border-gray-200 p-5">
                                    <h2 className="text-base font-semibold text-gray-900 mb-4">Recuperação Mensal</h2>
                                    {negotiationsChartData.length > 0 ? (
                                        <ResponsiveContainer width="100%" height={240}>
                                            <LineChart data={negotiationsChartData} margin={{ top: 0, right: 10, left: 0, bottom: 20 }}>
                                                <CartesianGrid strokeDasharray="3 3" stroke="#ccc" />
                                                <XAxis dataKey="name" tick={{ fontSize: 11 }} angle={-20} textAnchor="end" />
                                                <YAxis tick={{ fontSize: 11 }} />
                                                <Tooltip formatter={(val: any) => formatCurrency(val)} />
                                                <Legend />
                                                <Line type="monotone" dataKey="valor" name="Valor Recuperado" stroke="#ef4444" strokeWidth={2} dot={{ r: 4 }} />
                                                <Line type="monotone" dataKey="total" name="Quantidade" stroke="#f59e0b" strokeWidth={2} dot={{ r: 4 }} />
                                            </LineChart>
                                        </ResponsiveContainer>
                                    ) : (
                                        <p className="text-center text-gray-400 py-10">Nenhum dado disponível</p>
                                    )}
                                </div>
                            </div>

                            {/* Executive Summary */}
                            <div className="bg-white rounded-lg border border-gray-200 p-5">
                                <h2 className="text-base font-semibold text-gray-900 mb-4">Resumo Executivo</h2>
                                <div className="flex flex-col gap-4">
                                    <div className="bg-gray-50 rounded-lg p-4 flex items-center justify-between">
                                        <div>
                                            <p className="text-sm text-gray-500">Volume Total de Inadimplência</p>
                                            <p className="text-base font-semibold text-gray-900">{formatCurrency(totalProposed)}</p>
                                        </div>
                                        <div className="text-right">
                                            <p className="text-sm text-gray-500">Valor Médio por Cliente</p>
                                            <p className="text-base font-semibold text-gray-900">
                                                {formatCurrency(totalCustomers > 0 ? totalProposed / totalCustomers : 0)}
                                            </p>
                                        </div>
                                    </div>
                                    <div className="bg-gray-50 rounded-lg p-4 flex items-center justify-between">
                                        <div>
                                            <p className="text-sm text-gray-500">Total Recuperado</p>
                                            <p className="text-base font-semibold text-green-600">{formatCurrency(amountRecovered)}</p>
                                        </div>
                                        <div className="text-right">
                                            <p className="text-sm text-gray-500">Saldo a Recuperar</p>
                                            <p className="text-base font-semibold text-orange-500">{formatCurrency(saldoARecuperar)}</p>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </>
                    )}
                </>
            )}
        </div>
    );
}
