'use client';

import { useState, useMemo, useEffect } from 'react';
import { User } from '@/types';
import { dashboardService } from '@/features/dashboard/services/dashboard.service';
import { usersService } from '@/features/users/services/users.service';
import { formatCurrency } from '@/lib/utils/formatters';
import { Users, DollarSign, TrendingUp, Wallet, PiggyBank, Search, Plus, ArrowUp, ArrowDown, Filter, Download, Globe, Package, GraduationCap } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { LineChart, Line, BarChart, Bar, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';

interface DashboardProps {
  currentUser: User;
  onNavigate: (page: string) => void;
  onCreateDebtor: () => void;
}

export function Dashboard({ currentUser, onNavigate, onCreateDebtor }: DashboardProps) {
  const [selectedManager, setSelectedManager] = useState<string>('all');
  const [allDebtors, setAllDebtors] = useState<any[]>([]);
  const [allNegotiations, setAllNegotiations] = useState<any[]>([]);
  const [allUsers, setAllUsers] = useState<any[]>([]);

  useEffect(() => {
    dashboardService.getDebtors().then(data => setAllDebtors(data)).catch(() => {});
    dashboardService.getNegotiations().then(data => setAllNegotiations(data)).catch(() => {});
    usersService.listAll().then(data => setAllUsers(data)).catch(() => {});
  }, []);

  const managers = allUsers.filter((u: any) => u.role === 'admin' || u.role === 'gestor');

  const debtors = useMemo(() => {
    if (selectedManager === 'all') return allDebtors;
    return allDebtors.filter((d: any) => d.createdBy === selectedManager);
  }, [allDebtors, selectedManager]);

  const negotiations = useMemo(() => {
    if (selectedManager === 'all') return allNegotiations;
    const debtorIds = debtors.map((d: any) => d.id);
    return allNegotiations.filter((n: any) => debtorIds.includes(n.debtorId));
  }, [allNegotiations, debtors, selectedManager]);

  const kpis = useMemo(() => {
    const totalDebtors = debtors.filter((d: any) => d.status === 'ativo' || d.status === 'em_negociacao').length;

    const totalDebt = debtors
      .filter((d: any) => d.status === 'ativo' || d.status === 'em_negociacao')
      .reduce((sum: number, d: any) => {
        if (d.installments && d.installments.length > 0) {
          const totalWithFees = d.installments.reduce((acc: number, inst: any) => acc + inst.valor, 0);
          return sum + totalWithFees;
        }
        return sum + d.totalDebt;
      }, 0);

    const activeNegotiations = negotiations.filter(
      (n: any) => n.status === 'em_negociacao' || n.status === 'acordado'
    ).length;

    const currentMonth = new Date().getMonth();
    const currentYear = new Date().getFullYear();
    const recoveredThisMonth = negotiations
      .filter((n: any) => {
        const createdDate = new Date(n.createdAt);
        return createdDate.getMonth() === currentMonth && createdDate.getFullYear() === currentYear;
      })
      .reduce((sum: number, n: any) => sum + (n.amountRecovered || 0), 0);

    const lastMonth = currentMonth === 0 ? 11 : currentMonth - 1;
    const lastMonthYear = currentMonth === 0 ? currentYear - 1 : currentYear;
    const recoveredLastMonth = negotiations
      .filter((n: any) => {
        const createdDate = new Date(n.createdAt);
        return createdDate.getMonth() === lastMonth && createdDate.getFullYear() === lastMonthYear;
      })
      .reduce((sum: number, n: any) => sum + (n.amountRecovered || 0), 0);

    const recoveryGrowth = recoveredLastMonth > 0
      ? ((recoveredThisMonth - recoveredLastMonth) / recoveredLastMonth) * 100
      : 0;

    return { totalDebtors, totalDebt, activeNegotiations, recoveredThisMonth, recoveryGrowth };
  }, [debtors, negotiations]);

  const chartData = useMemo(() => {
    const months: { month: string; inadimplencia: number; recuperado: number; }[] = [];
    const currentDate = new Date();

    for (let i = 5; i >= 0; i--) {
      const date = new Date(currentDate.getFullYear(), currentDate.getMonth() - i, 1);
      const monthName = date.toLocaleDateString('pt-BR', { month: 'short' });
      const monthYear = `${monthName}/${date.getFullYear().toString().slice(-2)}`;

      const monthDebt = debtors
        .filter((d: any) => {
          const debtDate = new Date(d.debtDate);
          return debtDate <= date && (d.status === 'ativo' || d.status === 'em_negociacao');
        })
        .reduce((sum: number, d: any) => sum + d.totalDebt, 0);

      const monthRecovered = negotiations
        .filter((n: any) => {
          const createdDate = new Date(n.createdAt);
          return createdDate.getMonth() === date.getMonth() && createdDate.getFullYear() === date.getFullYear();
        })
        .reduce((sum: number, n: any) => sum + (n.amountRecovered || 0), 0);

      months.push({
        month: monthYear,
        inadimplencia: monthDebt / 1000,
        recuperado: monthRecovered / 1000,
      });
    }

    return months;
  }, [debtors, negotiations]);

  const statusDistribution = useMemo(() => {
    const distribution = {
      ativo: 0,
      em_negociacao: 0,
      acordado: 0,
      quitado: 0,
      inativo: 0,
    };

    debtors.forEach((d: any) => {
      if (d.status in distribution) {
        (distribution as any)[d.status]++;
      }
    });

    return [
      { name: 'Inadimplente', value: distribution.ativo, color: '#ef4444' },
      { name: 'Em Negociação', value: distribution.em_negociacao, color: '#f59e0b' },
      { name: 'Parcialmente Pago', value: distribution.acordado, color: '#3b82f6' },
      { name: 'Adimplente', value: distribution.quitado, color: '#10b981' },
      { name: 'Inativo', value: distribution.inativo, color: '#6b7280' },
    ];
  }, [debtors]);

  const handleExportMetrics = () => {
    const managerName = selectedManager === 'all'
      ? 'Todos os Gestores'
      : managers.find((m: any) => m.id === selectedManager)?.name || 'Desconhecido';

    const currentDate = new Date().toLocaleDateString('pt-BR');

    const csvContent = [
      ['=== RELATÓRIO DE MÉTRICAS - TRADESTARS ==='],
      [`Data de Exportação: ${currentDate}`],
      [`Gestor: ${managerName}`],
      [`Exportado por: ${currentUser.name}`],
      [''],
      ['=== INDICADORES PRINCIPAIS ==='],
      ['Métrica', 'Valor'],
      ['Total de Inadimplentes', kpis.totalDebtors],
      ['Valor Total em Atraso', formatCurrency(kpis.totalDebt)],
      ['Negociações Ativas', kpis.activeNegotiations],
      ['Recuperado no Mês Atual', formatCurrency(kpis.recoveredThisMonth)],
      ['Crescimento vs Mês Anterior', `${kpis.recoveryGrowth >= 0 ? '+' : ''}${kpis.recoveryGrowth.toFixed(1)}%`],
      [''],
      ['=== DISTRIBUIÇÃO POR STATUS ==='],
      ['Status', 'Quantidade'],
      ...statusDistribution.map(s => [s.name, s.value]),
      [''],
      ['=== EVOLUÇÃO DOS ÚLTIMOS 6 MESES ==='],
      ['Mês', 'Inadimplência (R$)', 'Recuperado (R$)'],
      ...chartData.map(d => [
        d.month,
        `R$ ${(d.inadimplencia * 1000).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        `R$ ${(d.recuperado * 1000).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
      ]),
      [''],
      ['=== MÉTRICAS DE DESEMPENHO ==='],
      ['Indicador', 'Percentual'],
      ['Taxa de Recuperação', `${kpis.totalDebt > 0 ? ((kpis.recoveredThisMonth / kpis.totalDebt) * 100).toFixed(1) : 0}%`],
      ['Taxa de Negociação', `${kpis.totalDebtors > 0 ? ((kpis.activeNegotiations / kpis.totalDebtors) * 100).toFixed(1) : 0}%`],
      [''],
      ['=== RESUMO FINANCEIRO ==='],
      ['Item', 'Valor'],
      ['Total em Dívida', formatCurrency(kpis.totalDebt)],
      ['Recuperado no Mês', formatCurrency(kpis.recoveredThisMonth)],
      ['Saldo Pendente', formatCurrency(kpis.totalDebt - kpis.recoveredThisMonth)],
    ].map(row => row.join(';')).join('\n');

    const blob = new Blob(['\ufeff' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `metricas_dashboard_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    window.URL.revokeObjectURL(url);
  };

  return (
    <div className="p-4 md:p-6 lg:p-8 bg-gray-50 min-h-screen">
      <div className="mb-6 md:mb-8">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-4">
          <div>
            <h1 className="text-gray-900 text-[24px] font-semibold mb-2">Dashboard</h1>
            <p className="text-gray-600 text-sm md:text-base">Visão Geral da Carteira de Inadimplentes</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <Filter className="w-4 h-4 text-gray-500" />
              <span className="text-gray-600 text-sm whitespace-nowrap">Filtrar por:</span>
            </div>
            <select
              value={selectedManager}
              onChange={(e) => setSelectedManager(e.target.value)}
              className="px-4 py-2 border border-gray-300 rounded-md bg-white text-gray-900 text-sm focus:outline-none focus:ring-2 focus:ring-[#0066ff] focus:border-transparent transition-all hover:border-gray-400 min-w-[180px]"
            >
              <option value="all">Todos os Gestores</option>
              {managers.map((manager: any) => (
                <option key={manager.id} value={manager.id}>{manager.name}</option>
              ))}
            </select>
            <Button variant="outline" size="md" icon={Download} onClick={handleExportMetrics} className="flex-1 md:flex-initial">
              <span className="hidden sm:inline">Exportar</span>
              <span className="sm:hidden">Exportar</span>
            </Button>
            <Button variant="outline" size="md" icon={Search} onClick={() => onNavigate('debtors')} className="flex-1 md:flex-initial">
              <span className="hidden sm:inline">Buscar Aluno</span>
              <span className="sm:hidden">Buscar</span>
            </Button>
            <Button variant="primary" size="md" icon={Plus} onClick={onCreateDebtor} className="flex-1 md:flex-initial">
              <span className="hidden sm:inline">Nova Inadimplência</span>
              <span className="sm:hidden">Nova</span>
            </Button>
          </div>
        </div>

        {selectedManager !== 'all' && (
          <p className="text-sm text-gray-500 mt-1">
            Exibindo dados de {managers.find((m: any) => m.id === selectedManager)?.name}
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 md:gap-6 mb-6">
        <div className="bg-white rounded-lg shadow p-6 border-l-4 border-orange-500">
          <div className="flex items-center justify-between mb-2">
            <div className="p-3 bg-orange-100 rounded-lg"><Users className="w-6 h-6 text-orange-600" /></div>
          </div>
          <p className="text-gray-600 text-sm mb-1">Total de Inadimplentes</p>
          <p className="text-gray-900 text-[24px]">{kpis.totalDebtors}</p>
          <p className="text-gray-500 text-xs mt-2">Alunos ativos e em negociação</p>
        </div>

        <div className="bg-white rounded-lg shadow p-6 border-l-4 border-red-500">
          <div className="flex items-center justify-between mb-2">
            <div className="p-3 bg-red-100 rounded-lg"><DollarSign className="w-6 h-6 text-red-600" /></div>
          </div>
          <p className="text-gray-600 text-sm mb-1">Valor Total em Atraso</p>
          <p className="text-red-600 text-[24px]">{formatCurrency(kpis.totalDebt)}</p>
          <p className="text-gray-500 text-xs mt-2">Incluindo juros e multas</p>
        </div>

        <div className="bg-white rounded-lg shadow p-6 border-l-4 border-blue-500">
          <div className="flex items-center justify-between mb-2">
            <div className="p-3 bg-blue-100 rounded-lg"><TrendingUp className="w-6 h-6 text-blue-600" /></div>
          </div>
          <p className="text-gray-600 text-sm mb-1">Negociações Ativas</p>
          <p className="text-gray-900 text-[24px]">{kpis.activeNegotiations}</p>
          <p className="text-gray-500 text-xs mt-2">Em negociação ou acordadas</p>
        </div>

        <div className="bg-white rounded-lg shadow p-6 border-l-4 border-green-500">
          <div className="flex items-center justify-between mb-2">
            <div className="p-3 bg-green-100 rounded-lg"><Wallet className="w-6 h-6 text-green-600" /></div>
          </div>
          <p className="text-gray-600 text-sm mb-1">Recuperado no Mês</p>
          <p className="text-green-600 text-[24px]">{formatCurrency(kpis.recoveredThisMonth)}</p>
          <div className="flex items-center gap-1 mt-2">
            {kpis.recoveryGrowth >= 0 ? (
              <><ArrowUp className="w-4 h-4 text-green-600" /><span className="text-green-600 text-xs">+{kpis.recoveryGrowth.toFixed(1)}%</span></>
            ) : (
              <><ArrowDown className="w-4 h-4 text-red-600" /><span className="text-red-600 text-xs">{kpis.recoveryGrowth.toFixed(1)}%</span></>
            )}
            <span className="text-gray-500 text-xs ml-1">vs mês anterior</span>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow p-6 border-l-4 border-purple-500">
          <div className="flex items-center justify-between mb-2">
            <div className="p-3 bg-purple-100 rounded-lg"><PiggyBank className="w-6 h-6 text-purple-600" /></div>
          </div>
          <p className="text-gray-600 text-sm mb-1">Saldo Pendente</p>
          <p className="text-gray-900 text-[24px]">{formatCurrency(kpis.totalDebt - kpis.recoveredThisMonth)}</p>
          <p className="text-gray-500 text-xs mt-2">Dívida total menos recuperado</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-6 mb-6">
        <div className="bg-white rounded-lg shadow p-4 md:p-6">
          <h2 className="text-gray-900 mb-4 text-base md:text-lg">Evolução da Inadimplência</h2>
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
              <XAxis dataKey="month" stroke="#6b7280" style={{ fontSize: '12px' }} />
              <YAxis stroke="#6b7280" style={{ fontSize: '12px' }} tickFormatter={(value) => `${value}k`} />
              <Tooltip
                formatter={(value: any) => [`R$ ${(value * 1000).toLocaleString('pt-BR')}`, '']}
                contentStyle={{ backgroundColor: 'white', border: '1px solid #e5e7eb', borderRadius: '8px', fontSize: '12px', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                itemStyle={{ color: '#111827', fontWeight: 500 }}
                labelStyle={{ color: '#374151', fontWeight: 600 }}
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} formatter={(value) => value === 'inadimplencia' ? 'Inadimplência' : 'Recuperado'} />
              <Line type="monotone" dataKey="inadimplencia" stroke="#ef4444" strokeWidth={2} dot={{ fill: '#ef4444', r: 4 }} activeDot={{ r: 6 }} />
              <Line type="monotone" dataKey="recuperado" stroke="#10b981" strokeWidth={2} dot={{ fill: '#10b981', r: 4 }} activeDot={{ r: 6 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>

        <div className="bg-white rounded-lg shadow p-4 md:p-6">
          <h2 className="text-gray-900 mb-4 text-base md:text-lg">Distribuição por Status</h2>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={statusDistribution}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
              <XAxis dataKey="name" stroke="#6b7280" style={{ fontSize: '12px' }} angle={-45} textAnchor="end" height={80} />
              <YAxis stroke="#6b7280" style={{ fontSize: '12px' }} />
              <Tooltip
                formatter={(value: any) => [`${value} alunos`, 'Quantidade']}
                cursor={{ fill: '#f3f4f6' }}
                contentStyle={{ backgroundColor: 'white', border: '1px solid #e5e7eb', borderRadius: '8px', fontSize: '12px', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                itemStyle={{ color: '#111827', fontWeight: 500 }}
                labelStyle={{ color: '#374151', fontWeight: 600 }}
              />
              <Bar dataKey="value" radius={[8, 8, 0, 0]}>
                {statusDistribution.map((status) => (
                  <Cell key={status.name} fill={status.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
        <div className="bg-white rounded-lg shadow p-4 md:p-6">
          <h3 className="text-gray-700 mb-4 text-sm md:text-base">Alunos por Status</h3>
          <div className="space-y-3">
            {statusDistribution.map(status => (
              <div key={status.name} className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full" style={{ backgroundColor: status.color }} />
                  <span className="text-gray-600 text-sm">{status.name}</span>
                </div>
                <span className="text-gray-900 text-sm md:text-base">{status.value}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-lg shadow p-4 md:p-6">
          <h3 className="text-gray-700 mb-4 text-sm md:text-base">Desempenho Atual</h3>
          <div className="space-y-4">
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-gray-600 text-sm">Taxa de Recuperação</span>
                <span className="text-gray-900 text-sm md:text-base">{kpis.totalDebt > 0 ? ((kpis.recoveredThisMonth / kpis.totalDebt) * 100).toFixed(1) : 0}%</span>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-2">
                <div className="bg-green-500 h-2 rounded-full transition-all duration-300" style={{ width: `${Math.min(100, kpis.totalDebt > 0 ? (kpis.recoveredThisMonth / kpis.totalDebt) * 100 : 0)}%` }} />
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-gray-600 text-sm">Negociações/Total</span>
                <span className="text-gray-900 text-sm md:text-base">{kpis.totalDebtors > 0 ? ((kpis.activeNegotiations / kpis.totalDebtors) * 100).toFixed(1) : 0}%</span>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-2">
                <div className="bg-blue-500 h-2 rounded-full transition-all duration-300" style={{ width: `${Math.min(100, kpis.totalDebtors > 0 ? (kpis.activeNegotiations / kpis.totalDebtors) * 100 : 0)}%` }} />
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-6">
        <h2 className="text-gray-900 mb-4 text-base md:text-lg">Novas Visões</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-6">
          {[
            { key: 'country', title: 'Dívida por País', icon: Globe },
            { key: 'product', title: 'Dívida por Produto', icon: Package },
            { key: 'turma', title: 'Dívida por Turma', icon: GraduationCap },
          ].map(({ key, title, icon: Icon }) => (
            <div key={key} className="bg-white rounded-lg shadow border-2 border-dashed border-gray-200 p-4 md:p-6 flex flex-col items-center justify-center text-center min-h-[180px]">
              <div className="p-3 bg-gray-100 rounded-lg mb-3">
                <Icon className="w-6 h-6 text-gray-400" />
              </div>
              <h3 className="text-gray-700 text-sm md:text-base mb-1">{title}</h3>
              <span className="text-gray-400 text-xs">Em breve</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
