'use client';

import { useEffect, useState } from 'react';
import { User } from '@/types';
import { useDashboard } from '@/features/dashboard/hooks/useDashboard';
import { usersService } from '@/features/users/services/users.service';
import { formatCurrency } from '@/lib/utils/formatters';
import { Users, DollarSign, TrendingUp, Wallet, PiggyBank, Plus, ArrowUp, ArrowDown, Download, AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { FloatingLabelSelect } from '@/components/ui/FloatingLabelInput';
import { LineChart, Line, BarChart, Bar, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { downloadCsv, CsvValue } from '@/lib/utils/csv';
import { auditService } from '@/features/audit/services/audit.service';

interface DashboardProps {
  currentUser: User;
  onCreateCustomer: () => void;
}

export function Dashboard({ currentUser, onCreateCustomer }: DashboardProps) {
  const isOperator = currentUser.role === 'operador';
  // Operador começa (e fica) escopado a si mesmo — o backend ignora o
  // managerId pra esse papel e usa sempre o próprio id, então o valor aqui
  // existe pra tela dizer a verdade, não pra mudar o resultado.
  const [selectedManager, setSelectedManager] = useState<string>(
    isOperator ? currentUser.id : 'all',
  );
  const [allUsers, setAllUsers] = useState<any[]>([]);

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

  const { kpis, chartData, statusDistribution, error } = useDashboard({
    managerId: selectedManager === 'all' ? undefined : selectedManager,
  });

  const handleExportMetrics = () => {
    // Operador exporta só a própria carteira, então o cabeçalho não pode dizer
    // "Todos os Usuários" — o CSV circula fora do sistema e viraria um número
    // atribuído ao escopo errado.
    const managerName = isOperator
      ? currentUser.name
      : selectedManager === 'all'
        ? 'Todos os Usuários'
        : managers.find((m: any) => m.id === selectedManager)?.name || 'Desconhecido';

    const currentDate = new Date().toLocaleDateString('pt-BR');

    // Títulos sem "=" na frente: o Excel lia "=== RELATÓRIO ===" como fórmula e
    // mostrava erro na célula.
    const csvContent: CsvValue[][] = [
      ['— RELATÓRIO DE MÉTRICAS - TRADESTARS —'],
      [`Data de Exportação: ${currentDate}`],
      [`Usuário: ${managerName}`],
      [`Exportado por: ${currentUser.name}`],
      [''],
      ['— INDICADORES PRINCIPAIS —'],
      ['Métrica', 'Valor'],
      ['Total de Inadimplentes', kpis.totalCustomers],
      ['Valor Total em Atraso', formatCurrency(kpis.totalOpenAmount)],
      ['Negociações Ativas', kpis.activeNegotiations],
      ['Recuperado no Mês Atual', formatCurrency(kpis.recoveredThisMonth)],
      ['Crescimento vs Mês Anterior', `${kpis.recoveryGrowth >= 0 ? '+' : ''}${kpis.recoveryGrowth.toFixed(1)}%`],
      [''],
      ['— DISTRIBUIÇÃO POR STATUS —'],
      ['Status', 'Quantidade'],
      ...statusDistribution.map(s => [s.name, s.value]),
      [''],
      ['— EVOLUÇÃO DOS ÚLTIMOS 6 MESES —'],
      ['Mês', 'Inadimplência (R$)', 'Recuperado (R$)'],
      ...chartData.map(d => [
        d.month,
        `R$ ${(d.inadimplencia * 1000).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        `R$ ${(d.recuperado * 1000).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
      ]),
      [''],
      ['— MÉTRICAS DE DESEMPENHO —'],
      ['Indicador', 'Percentual'],
      ['Taxa de Recuperação', `${kpis.totalOpenAmount > 0 ? ((kpis.recoveredThisMonth / kpis.totalOpenAmount) * 100).toFixed(1) : 0}%`],
      ['Taxa de Negociação', `${kpis.totalCustomers > 0 ? ((kpis.activeNegotiations / kpis.totalCustomers) * 100).toFixed(1) : 0}%`],
      [''],
      ['— RESUMO FINANCEIRO —'],
      ['Item', 'Valor'],
      ['Total em Dívida', formatCurrency(kpis.totalOpenAmount)],
      ['Recuperado no Mês', formatCurrency(kpis.recoveredThisMonth)],
      ['Saldo Pendente', formatCurrency(kpis.totalOpenAmount - kpis.recoveredThisMonth)],
    ];

    // Escapa cada célula — nome de usuário e de status entram aqui (lib/utils/csv.ts).
    downloadCsv(`metricas_dashboard_${new Date().toISOString().split('T')[0]}.csv`, csvContent, ';');
    auditService.create({ action: 'Exportar', module: 'relatórios', details: 'Exportou as métricas do Dashboard' });
  };

  return (
    <div className="p-4 md:p-6 lg:p-8 bg-light-200 min-h-screen">
      <div className="mb-6 md:mb-8">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-4">
          <div>
            <h1 className="text-black text-heading-xl mb-2">Dashboard</h1>
            <p className="text-text-secondary text-body-md md:text-body-lg">Visão Geral da Carteira de Inadimplentes</p>
          </div>
        </div>

        {/* Filtro por usuário do setor de Cobrança — select com floating label,
            padrão de filtro do design system (mesmo componente usado no
            TradeActive/TradeSpot), na mesma linha das ações. */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          {/* Operador vê o filtro, mas travado no próprio nome: o backend sempre
              escopa esse papel à própria carteira (DashboardController), e antes a
              tela mostrava "Todos os Usuários" — dizia o contrário do que estava
              sendo exibido. Campo desabilitado em vez de escondido, pra que o
              escopo fique explícito em vez de invisível. */}
          {isOperator ? (
            <FloatingLabelSelect
              label="Filtrar por Usuário"
              value={currentUser.id}
              onChange={() => {}}
              disabled
              className="w-full sm:w-auto sm:min-w-[260px]"
            >
              <option value={currentUser.id}>{currentUser.name} (você)</option>
            </FloatingLabelSelect>
          ) : (
            <FloatingLabelSelect
              label="Filtrar por Usuário"
              value={selectedManager}
              onChange={(e) => setSelectedManager(e.target.value)}
              className="w-full sm:w-auto sm:min-w-[260px]"
            >
              <option value="all">Todos os Usuários</option>
              {managers.map((manager: any) => (
                <option key={manager.id} value={manager.id}>{manager.name}</option>
              ))}
            </FloatingLabelSelect>
          )}
          {/* h-12 nos dois botões: mesma altura do select, pra linha ficar alinhada. */}
          <div className="flex items-center gap-3">
            <Button variant="outline" size="md" icon={Download} onClick={handleExportMetrics} className="flex-1 sm:flex-initial h-12">
              <span className="hidden sm:inline">Exportar</span>
              <span className="sm:hidden">Exportar</span>
            </Button>
            <Button variant="primary" size="md" icon={Plus} onClick={onCreateCustomer} className="flex-1 sm:flex-initial h-12">
              <span className="hidden sm:inline">Nova Inadimplência</span>
              <span className="sm:hidden">Nova</span>
            </Button>
          </div>
        </div>
      </div>

      {/* Falha de carregamento tem de aparecer: zero num painel financeiro é
          indistinguível de "não há inadimplente", e quem lê toma decisão com
          base nisso. */}
      {error && (
        <div
          role="alert"
          className="bg-white rounded-sm p-4 border-2 border-status-warning mb-6 flex items-start gap-3"
        >
          <AlertTriangle className="w-5 h-5 flex-shrink-0 text-status-warning mt-0.5" />
          <div>
            <p className="text-black text-body-lg font-semibold">
              Não foi possível carregar os indicadores
            </p>
            <p className="text-text-secondary text-body-md">
              {error} Os valores abaixo estão zerados por falta de dado, não porque a
              carteira esteja vazia. Recarregue a página; se persistir, avise o time técnico.
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 md:gap-6 mb-6">
        <div className="bg-white rounded-sm p-6 border-2 border-light-400">
          <div className="flex items-center justify-between mb-2">
            <div className="p-3 bg-status-orange/10 rounded-sm"><Users className="w-6 h-6 text-status-orange" /></div>
          </div>
          <p className="text-text-secondary text-label uppercase tracking-wide mb-1">Total de Inadimplentes</p>
          <p className="text-text-primary text-title-lg">{kpis.totalCustomers}</p>
          <p className="text-text-secondary text-caption mt-2">Alunos ativos e em negociação</p>
        </div>

        <div className="bg-white rounded-sm p-6 border-2 border-light-400">
          <div className="flex items-center justify-between mb-2">
            <div className="p-3 bg-status-red/10 rounded-sm"><DollarSign className="w-6 h-6 text-status-red" /></div>
          </div>
          <p className="text-text-secondary text-label uppercase tracking-wide mb-1">Valor Total em Atraso</p>
          <p className="text-status-red text-title-lg">{formatCurrency(kpis.totalOpenAmount)}</p>
          <p className="text-text-secondary text-caption mt-2">Incluindo juros e multas</p>
        </div>

        <div className="bg-white rounded-sm p-6 border-2 border-light-400">
          <div className="flex items-center justify-between mb-2">
            <div className="p-3 bg-brand/10 rounded-sm"><TrendingUp className="w-6 h-6 text-brand" /></div>
          </div>
          <p className="text-text-secondary text-label uppercase tracking-wide mb-1">Negociações Ativas</p>
          <p className="text-text-primary text-title-lg">{kpis.activeNegotiations}</p>
          <p className="text-text-secondary text-caption mt-2">Em negociação ou acordadas</p>
        </div>

        <div className="bg-white rounded-sm p-6 border-2 border-light-400">
          <div className="flex items-center justify-between mb-2">
            <div className="p-3 bg-status-green/10 rounded-sm"><Wallet className="w-6 h-6 text-status-green" /></div>
          </div>
          <p className="text-text-secondary text-label uppercase tracking-wide mb-1">Recuperado no Mês</p>
          <p className="text-status-green text-title-lg">{formatCurrency(kpis.recoveredThisMonth)}</p>
          <div className="flex items-center gap-1 mt-2">
            {kpis.recoveryGrowth >= 0 ? (
              <><ArrowUp className="w-4 h-4 text-status-green" /><span className="text-status-green text-caption">+{kpis.recoveryGrowth.toFixed(1)}%</span></>
            ) : (
              <><ArrowDown className="w-4 h-4 text-status-red" /><span className="text-status-red text-caption">{kpis.recoveryGrowth.toFixed(1)}%</span></>
            )}
            <span className="text-text-secondary text-caption ml-1">vs mês anterior</span>
          </div>
        </div>

        <div className="bg-white rounded-sm p-6 border-2 border-light-400">
          <div className="flex items-center justify-between mb-2">
            <div className="p-3 bg-status-purple/10 rounded-sm"><PiggyBank className="w-6 h-6 text-status-purple" /></div>
          </div>
          <p className="text-text-secondary text-label uppercase tracking-wide mb-1">Saldo Pendente</p>
          <p className="text-text-primary text-title-lg">{formatCurrency(kpis.totalOpenAmount - kpis.recoveredThisMonth)}</p>
          <p className="text-text-secondary text-caption mt-2">Dívida total menos recuperado</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-6 mb-6">
        <div className="bg-white rounded-sm p-4 md:p-6 select-none border-2 border-light-400">
          <h2 className="text-text-primary mb-4 text-body-lg md:text-title-md">Evolução da Inadimplência</h2>
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#d9d9d9" />
              <XAxis dataKey="month" stroke="#808080" style={{ fontSize: '12px' }} />
              <YAxis stroke="#808080" style={{ fontSize: '12px' }} tickFormatter={(value) => `${value}k`} />
              <Tooltip
                formatter={(value: any) => [`R$ ${(value * 1000).toLocaleString('pt-BR')}`, '']}
                contentStyle={{ backgroundColor: 'white', border: '1px solid #d9d9d9', borderRadius: 'var(--ts-radius-sm)', fontSize: '12px', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                itemStyle={{ color: '#000000', fontWeight: 500 }}
                labelStyle={{ color: '#000000', fontWeight: 600 }}
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} formatter={(value) => value === 'inadimplencia' ? 'Inadimplência' : 'Recuperado'} />
              <Line type="monotone" dataKey="inadimplencia" stroke="#ff0000" strokeWidth={2} dot={{ fill: '#ff0000', r: 4 }} activeDot={{ r: 6 }} />
              <Line type="monotone" dataKey="recuperado" stroke="#00e676" strokeWidth={2} dot={{ fill: '#00e676', r: 4 }} activeDot={{ r: 6 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>

        <div className="bg-white rounded-sm p-4 md:p-6 select-none border-2 border-light-400">
          <h2 className="text-text-primary mb-4 text-body-lg md:text-title-md">Distribuição por Status</h2>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={statusDistribution}>
              <CartesianGrid strokeDasharray="3 3" stroke="#d9d9d9" />
              <XAxis dataKey="name" stroke="#808080" style={{ fontSize: '12px' }} angle={-45} textAnchor="end" height={80} />
              <YAxis stroke="#808080" style={{ fontSize: '12px' }} />
              <Tooltip
                formatter={(value: any) => [`${value} alunos`, 'Quantidade']}
                cursor={{ fill: '#f5f5f5' }}
                contentStyle={{ backgroundColor: 'white', border: '1px solid #d9d9d9', borderRadius: 'var(--ts-radius-sm)', fontSize: '12px', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                itemStyle={{ color: '#000000', fontWeight: 500 }}
                labelStyle={{ color: '#000000', fontWeight: 600 }}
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
        <div className="bg-white rounded-sm p-4 md:p-6 border-2 border-light-400">
          <h3 className="text-text-primary mb-4 text-body-md md:text-body-lg">Desempenho Atual</h3>
          <div className="space-y-4">
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-text-secondary text-body-md">Taxa de Recuperação</span>
                <span className="text-text-primary text-body-md md:text-body-lg">{kpis.totalOpenAmount > 0 ? ((kpis.recoveredThisMonth / kpis.totalOpenAmount) * 100).toFixed(1) : 0}%</span>
              </div>
              <div className="w-full bg-light-400 rounded-full h-2">
                <div className="bg-status-green h-2 rounded-full transition-all duration-300" style={{ width: `${Math.min(100, kpis.totalOpenAmount > 0 ? (kpis.recoveredThisMonth / kpis.totalOpenAmount) * 100 : 0)}%` }} />
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-text-secondary text-body-md">Negociações/Total</span>
                <span className="text-text-primary text-body-md md:text-body-lg">{kpis.totalCustomers > 0 ? ((kpis.activeNegotiations / kpis.totalCustomers) * 100).toFixed(1) : 0}%</span>
              </div>
              <div className="w-full bg-light-400 rounded-full h-2">
                <div className="bg-brand h-2 rounded-full transition-all duration-300" style={{ width: `${Math.min(100, kpis.totalCustomers > 0 ? (kpis.activeNegotiations / kpis.totalCustomers) * 100 : 0)}%` }} />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
