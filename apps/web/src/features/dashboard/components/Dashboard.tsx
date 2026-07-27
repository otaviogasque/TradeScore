'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { User } from '@/types';
import { useDashboard } from '@/features/dashboard/hooks/useDashboard';
import { usersService } from '@/features/users/services/users.service';
import { formatCurrency } from '@/lib/utils/formatters';
import { Users, DollarSign, TrendingUp, Wallet, PiggyBank, Plus, ArrowUp, ArrowDown, Download, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { LineChart, Line, BarChart, Bar, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';

interface DashboardProps {
  currentUser: User;
  onCreateCustomer: () => void;
}

export function Dashboard({ currentUser, onCreateCustomer }: DashboardProps) {
  const isOperator = currentUser.role === 'operador';
  const [selectedManager, setSelectedManager] = useState<string>('all');
  const [allUsers, setAllUsers] = useState<any[]>([]);
  const [managerSearchTerm, setManagerSearchTerm] = useState('');
  const [isManagerDropdownOpen, setIsManagerDropdownOpen] = useState(false);
  const managerSearchRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (managerSearchRef.current && !managerSearchRef.current.contains(e.target as Node)) {
        setIsManagerDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    // Operador é sempre escopado à própria carteira no backend (ver
    // DashboardController), então esse filtro não tem efeito nenhum pra ele —
    // nem vale a pena chamar GET /users, que é bloqueado (403) pra esse papel.
    if (isOperator) return;
    usersService.listAll().then(data => setAllUsers(data)).catch(() => {});
  }, [isOperator]);

  // Mesmo critério usado no restante do sistema pra identificar o setor de
  // Cobrança (ver Users.tsx > ALLOWED_DEPARTMENTS / NotificationsService.notifySectorLeads)
  // — todo mundo do setor entra aqui (não só admin/gestor), já que o backend
  // (DashboardController) só usa managerId como createdById, sem exigir papel.
  const normalizeDept = (d?: string) =>
    (d ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  const managers = allUsers.filter((u: any) => normalizeDept(u.department) === 'cobranca');

  const filteredManagers = useMemo(() => {
    const term = managerSearchTerm.trim().toLowerCase();
    if (!term) return managers;
    return managers.filter((m: any) => m.name.toLowerCase().includes(term));
  }, [managers, managerSearchTerm]);

  const handleSelectManager = (manager: any) => {
    setSelectedManager(manager.id);
    setManagerSearchTerm(manager.name);
    setIsManagerDropdownOpen(false);
  };

  const handleClearManagerSearch = () => {
    setSelectedManager('all');
    setManagerSearchTerm('');
  };

  const { kpis, chartData, statusDistribution } = useDashboard({
    managerId: selectedManager === 'all' ? undefined : selectedManager,
  });

  const handleExportMetrics = () => {
    const managerName = selectedManager === 'all'
      ? 'Todos os Usuários'
      : managers.find((m: any) => m.id === selectedManager)?.name || 'Desconhecido';

    const currentDate = new Date().toLocaleDateString('pt-BR');

    const csvContent = [
      ['=== RELATÓRIO DE MÉTRICAS - TRADESTARS ==='],
      [`Data de Exportação: ${currentDate}`],
      [`Usuário: ${managerName}`],
      [`Exportado por: ${currentUser.name}`],
      [''],
      ['=== INDICADORES PRINCIPAIS ==='],
      ['Métrica', 'Valor'],
      ['Total de Inadimplentes', kpis.totalCustomers],
      ['Valor Total em Atraso', formatCurrency(kpis.totalOpenAmount)],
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
      ['Taxa de Recuperação', `${kpis.totalOpenAmount > 0 ? ((kpis.recoveredThisMonth / kpis.totalOpenAmount) * 100).toFixed(1) : 0}%`],
      ['Taxa de Negociação', `${kpis.totalCustomers > 0 ? ((kpis.activeNegotiations / kpis.totalCustomers) * 100).toFixed(1) : 0}%`],
      [''],
      ['=== RESUMO FINANCEIRO ==='],
      ['Item', 'Valor'],
      ['Total em Dívida', formatCurrency(kpis.totalOpenAmount)],
      ['Recuperado no Mês', formatCurrency(kpis.recoveredThisMonth)],
      ['Saldo Pendente', formatCurrency(kpis.totalOpenAmount - kpis.recoveredThisMonth)],
    ].map(row => row.join(';')).join('\n');

    const blob = new Blob(['﻿' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `metricas_dashboard_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    window.URL.revokeObjectURL(url);
  };

  return (
    <div className="p-4 md:p-6 lg:p-8 bg-[#f5f5f5] min-h-screen">
      <div className="mb-6 md:mb-8">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-4">
          <div>
            <h1 className="text-black text-[28px] md:text-[36px] font-bold mb-2">Dashboard</h1>
            <p className="text-gray-600 text-sm md:text-base">Visão Geral da Carteira de Inadimplentes</p>
          </div>
        </div>

        {/* Linha de busca: filtra as métricas por usuário do setor de Cobrança
            digitando o nome (substitui o antigo select "Filtrar por Usuário"). */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          {!isOperator && (
            <div className="relative flex-1" ref={managerSearchRef}>
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400 pointer-events-none" />
              <input
                type="text"
                value={managerSearchTerm}
                onChange={(e) => {
                  setManagerSearchTerm(e.target.value);
                  setIsManagerDropdownOpen(true);
                  if (e.target.value.trim() === '') setSelectedManager('all');
                }}
                onFocus={() => setIsManagerDropdownOpen(true)}
                placeholder="Buscar usuário do setor de Cobrança..."
                className="w-full h-12 pl-12 pr-10 border-2 border-gray-300 rounded-md bg-white text-gray-900 placeholder-gray-400 focus:outline-none focus:border-[#0066ff] transition-colors"
              />
              {(managerSearchTerm || selectedManager !== 'all') && (
                <button
                  type="button"
                  onClick={handleClearManagerSearch}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-700 rounded-full hover:bg-gray-100 transition-colors"
                  title="Limpar"
                >
                  <X className="w-4 h-4" />
                </button>
              )}

              {isManagerDropdownOpen && (
                <div className="absolute z-50 w-full bg-white border border-gray-200 rounded-md shadow-lg mt-1 max-h-60 overflow-y-auto">
                  <button
                    type="button"
                    onMouseDown={(e) => { e.preventDefault(); handleClearManagerSearch(); setIsManagerDropdownOpen(false); }}
                    className={`w-full text-left px-4 py-2.5 text-sm transition-colors hover:bg-blue-50 hover:text-[#0066ff] ${selectedManager === 'all' ? 'bg-blue-50 text-[#0066ff] font-medium' : 'text-gray-900'}`}
                  >
                    Todos os usuários
                  </button>
                  {filteredManagers.map((manager: any) => (
                    <button
                      key={manager.id}
                      type="button"
                      onMouseDown={(e) => { e.preventDefault(); handleSelectManager(manager); }}
                      className={`w-full text-left px-4 py-2.5 text-sm transition-colors hover:bg-blue-50 hover:text-[#0066ff] ${manager.id === selectedManager ? 'bg-blue-50 text-[#0066ff] font-medium' : 'text-gray-900'}`}
                    >
                      {manager.name}
                    </button>
                  ))}
                  {filteredManagers.length === 0 && (
                    <p className="px-4 py-3 text-sm text-gray-500">Nenhum usuário encontrado</p>
                  )}
                </div>
              )}
            </div>
          )}
          <div className="flex items-center gap-3">
            <Button variant="outline" size="md" icon={Download} onClick={handleExportMetrics} className="flex-1 sm:flex-initial !border-2 !border-gray-300">
              <span className="hidden sm:inline">Exportar</span>
              <span className="sm:hidden">Exportar</span>
            </Button>
            <Button variant="primary" size="md" icon={Plus} onClick={onCreateCustomer} className="flex-1 sm:flex-initial">
              <span className="hidden sm:inline">Nova Inadimplência</span>
              <span className="sm:hidden">Nova</span>
            </Button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 md:gap-6 mb-6">
        <div className="bg-white rounded-lg p-6 border-2 border-gray-300">
          <div className="flex items-center justify-between mb-2">
            <div className="p-3 bg-orange-100 rounded-lg"><Users className="w-6 h-6 text-orange-600" /></div>
          </div>
          <p className="text-[#808080] text-[10px] font-normal uppercase tracking-wide mb-1">Total de Inadimplentes</p>
          <p className="text-gray-900 text-xl">{kpis.totalCustomers}</p>
          <p className="text-gray-500 text-xs mt-2">Alunos ativos e em negociação</p>
        </div>

        <div className="bg-white rounded-lg p-6 border-2 border-gray-300">
          <div className="flex items-center justify-between mb-2">
            <div className="p-3 bg-red-100 rounded-lg"><DollarSign className="w-6 h-6 text-red-600" /></div>
          </div>
          <p className="text-[#808080] text-[10px] font-normal uppercase tracking-wide mb-1">Valor Total em Atraso</p>
          <p className="text-red-600 text-xl">{formatCurrency(kpis.totalOpenAmount)}</p>
          <p className="text-gray-500 text-xs mt-2">Incluindo juros e multas</p>
        </div>

        <div className="bg-white rounded-lg p-6 border-2 border-gray-300">
          <div className="flex items-center justify-between mb-2">
            <div className="p-3 bg-blue-100 rounded-lg"><TrendingUp className="w-6 h-6 text-blue-600" /></div>
          </div>
          <p className="text-[#808080] text-[10px] font-normal uppercase tracking-wide mb-1">Negociações Ativas</p>
          <p className="text-gray-900 text-xl">{kpis.activeNegotiations}</p>
          <p className="text-gray-500 text-xs mt-2">Em negociação ou acordadas</p>
        </div>

        <div className="bg-white rounded-lg p-6 border-2 border-gray-300">
          <div className="flex items-center justify-between mb-2">
            <div className="p-3 bg-green-100 rounded-lg"><Wallet className="w-6 h-6 text-green-600" /></div>
          </div>
          <p className="text-[#808080] text-[10px] font-normal uppercase tracking-wide mb-1">Recuperado no Mês</p>
          <p className="text-green-600 text-xl">{formatCurrency(kpis.recoveredThisMonth)}</p>
          <div className="flex items-center gap-1 mt-2">
            {kpis.recoveryGrowth >= 0 ? (
              <><ArrowUp className="w-4 h-4 text-green-600" /><span className="text-green-600 text-xs">+{kpis.recoveryGrowth.toFixed(1)}%</span></>
            ) : (
              <><ArrowDown className="w-4 h-4 text-red-600" /><span className="text-red-600 text-xs">{kpis.recoveryGrowth.toFixed(1)}%</span></>
            )}
            <span className="text-gray-500 text-xs ml-1">vs mês anterior</span>
          </div>
        </div>

        <div className="bg-white rounded-lg p-6 border-2 border-gray-300">
          <div className="flex items-center justify-between mb-2">
            <div className="p-3 bg-purple-100 rounded-lg"><PiggyBank className="w-6 h-6 text-purple-600" /></div>
          </div>
          <p className="text-[#808080] text-[10px] font-normal uppercase tracking-wide mb-1">Saldo Pendente</p>
          <p className="text-gray-900 text-xl">{formatCurrency(kpis.totalOpenAmount - kpis.recoveredThisMonth)}</p>
          <p className="text-gray-500 text-xs mt-2">Dívida total menos recuperado</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-6 mb-6">
        <div className="bg-white rounded-lg p-4 md:p-6 select-none border-2 border-gray-300">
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

        <div className="bg-white rounded-lg p-4 md:p-6 select-none border-2 border-gray-300">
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

      <div className="grid grid-cols-1 gap-4 md:gap-6">
        <div className="bg-white rounded-lg p-4 md:p-6 border-2 border-gray-300">
          <h3 className="text-gray-700 mb-4 text-sm md:text-base">Desempenho Atual</h3>
          <div className="space-y-4">
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-gray-600 text-sm">Taxa de Recuperação</span>
                <span className="text-gray-900 text-sm md:text-base">{kpis.totalOpenAmount > 0 ? ((kpis.recoveredThisMonth / kpis.totalOpenAmount) * 100).toFixed(1) : 0}%</span>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-2">
                <div className="bg-green-500 h-2 rounded-full transition-all duration-300" style={{ width: `${Math.min(100, kpis.totalOpenAmount > 0 ? (kpis.recoveredThisMonth / kpis.totalOpenAmount) * 100 : 0)}%` }} />
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-gray-600 text-sm">Negociações/Total</span>
                <span className="text-gray-900 text-sm md:text-base">{kpis.totalCustomers > 0 ? ((kpis.activeNegotiations / kpis.totalCustomers) * 100).toFixed(1) : 0}%</span>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-2">
                <div className="bg-blue-500 h-2 rounded-full transition-all duration-300" style={{ width: `${Math.min(100, kpis.totalCustomers > 0 ? (kpis.activeNegotiations / kpis.totalCustomers) * 100 : 0)}%` }} />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
