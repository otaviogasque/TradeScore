'use client';

import { useState, useMemo, useEffect } from 'react';
import { User, Negotiation } from '@/types';
import { getNegotiations, getUsers, fetchNegotiations, fetchUsers, addActivityLog, getCommissionRates, setUserCommissionRate, getUserCommissionRate } from '@/utils/storage';
import { canExportFromModule } from '@/utils/permissions';
import { formatCurrency, formatDate } from '@/utils/formatters';
import { Download, DollarSign, TrendingUp, Users, Calendar, Percent, FileText, X, Edit2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { StatCard } from '@/components/ui/StatCard';
import { EmptyState } from '@/components/ui/EmptyState';
import { Modal, ModalFooter } from '@/components/ui/Modal';
import { FloatingLabelInput, FloatingLabelSelect } from '@/components/ui/FloatingLabelInput';
import { DateRangePicker } from '@/components/ui/DateRangePicker';
import { toast } from 'sonner';

interface CommissionsProps {
  currentUser: User;
}

interface UserCommission {
  userId: string;
  userName: string;
  totalNegotiations: number;
  totalRecovered: number;
  commission: number;
  commissionRate: number;
  negotiations: Negotiation[];
}

export function Commissions({ currentUser }: CommissionsProps) {
  const [negotiations, setNegotiationsState] = useState<Negotiation[]>(getNegotiations());
  const [users, setUsersState] = useState<User[]>(getUsers());

  useEffect(() => {
    fetchNegotiations().then(data => setNegotiationsState(data)).catch(() => {});
    fetchUsers().then(data => setUsersState(data)).catch(() => {});
  }, []);
  const [commissionRate, setCommissionRate] = useState(5);
  const [commissionRates, setCommissionRatesState] = useState<Record<string, number>>(getCommissionRates());
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [tempCommissionRate, setTempCommissionRate] = useState(commissionRate);
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editingUserRate, setEditingUserRate] = useState(0);

  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [selectedUserId, setSelectedUserId] = useState<string>('all');

  useEffect(() => {
    setNegotiationsState(getNegotiations());
  }, []);

  const userCommissions = useMemo(() => {
    let filteredNegotiations = negotiations.filter(neg => {
      if (neg.status !== 'acordado' && neg.status !== 'concluido') return false;
      if (!neg.amountRecovered || neg.amountRecovered <= 0) return false;

      if (startDate) {
        const negDate = new Date(neg.createdAt);
        if (negDate < new Date(startDate)) return false;
      }

      if (endDate) {
        const negDate = new Date(neg.createdAt);
        if (negDate > new Date(endDate)) return false;
      }

      if (selectedUserId !== 'all' && neg.createdBy !== selectedUserId) return false;

      return true;
    });

    const userMap = new Map<string, UserCommission>();

    filteredNegotiations.forEach(neg => {
      const userId = neg.createdBy ?? '';
      if (!userId) return;

      const userName = neg.createdByName || users.find(u => u.id === userId)?.name || 'Usuário Desconhecido';

      if (!userMap.has(userId)) {
        const userRate = getUserCommissionRate(userId) ?? commissionRate;
        userMap.set(userId, {
          userId,
          userName,
          totalNegotiations: 0,
          totalRecovered: 0,
          commission: 0,
          commissionRate: userRate,
          negotiations: [],
        });
      }

      const userComm = userMap.get(userId)!;
      userComm.totalNegotiations++;
      userComm.totalRecovered += neg.amountRecovered || 0;
      userComm.negotiations.push(neg);
    });

    const result = Array.from(userMap.values()).map(userComm => ({
      ...userComm,
      commission: userComm.totalRecovered * (userComm.commissionRate / 100),
    }));

    return result.sort((a, b) => b.totalRecovered - a.totalRecovered);
  }, [negotiations, commissionRate, startDate, endDate, selectedUserId, users, commissionRates]);

  const totals = useMemo(() => {
    return userCommissions.reduce(
      (acc, curr) => ({
        totalNegotiations: acc.totalNegotiations + curr.totalNegotiations,
        totalRecovered: acc.totalRecovered + curr.totalRecovered,
        totalCommission: acc.totalCommission + curr.commission,
      }),
      { totalNegotiations: 0, totalRecovered: 0, totalCommission: 0 }
    );
  }, [userCommissions]);

  const handleExport = () => {
    const csvRows = [
      ['Usuário', 'Negociações', 'Valor Recuperado', 'Taxa de Comissão (%)', 'Comissão'].join(','),
      ...userCommissions.map(uc =>
        [uc.userName, uc.totalNegotiations, uc.totalRecovered.toFixed(2), uc.commissionRate, uc.commission.toFixed(2)].join(',')
      ),
      ['', '', '', '', ''].join(','),
      ['TOTAL', totals.totalNegotiations, totals.totalRecovered.toFixed(2), '', totals.totalCommission.toFixed(2)].join(','),
    ];

    const csv = csvRows.join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `comissoes_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    addActivityLog({
      userId: currentUser.id,
      userName: currentUser.name,
      action: 'Exportação',
      module: 'comissões',
      details: 'Exportação de relatório de comissões',
    });
  };

  const handleSaveCommissionRate = () => {
    setCommissionRate(tempCommissionRate);
    setShowConfigModal(false);
    addActivityLog({
      userId: currentUser.id,
      userName: currentUser.name,
      action: 'Atualização',
      module: 'comissões',
      details: `Taxa de comissão padrão alterada para ${tempCommissionRate}%`,
    });
    toast.success('Taxa padrão atualizada com sucesso!');
  };

  const handleEditUserRate = (userId: string, currentRate: number) => {
    setEditingUserId(userId);
    setEditingUserRate(currentRate);
  };

  const handleSaveUserRate = () => {
    if (editingUserId) {
      setUserCommissionRate(editingUserId, editingUserRate);
      setCommissionRatesState(getCommissionRates());
      const userName = users.find(u => u.id === editingUserId)?.name || 'Usuário';
      addActivityLog({
        userId: currentUser.id,
        userName: currentUser.name,
        action: 'Atualização',
        module: 'comissões',
        details: `Taxa de comissão de ${userName} alterada para ${editingUserRate}%`,
      });
      toast.success(`Taxa de ${userName} atualizada para ${editingUserRate}%`);
      setEditingUserId(null);
    }
  };

  const handleCancelEditUserRate = () => setEditingUserId(null);

  const clearFilters = () => {
    setStartDate('');
    setEndDate('');
    setSelectedUserId('all');
  };

  const hasActiveFilters = startDate || endDate || selectedUserId !== 'all';

  return (
    <div className="p-4 md:p-6 max-w-[1400px] mx-auto">
      <div className="mb-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
          <div>
            <h1 className="text-[22px] font-bold text-[#202427] mb-1">Comissões</h1>
            <p className="text-[14px] text-[#71717a]">Visualize e gerencie as comissões por usuário</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" icon={Percent} onClick={() => { setTempCommissionRate(commissionRate); setShowConfigModal(true); }}>
              Configurar Taxa
            </Button>
            {canExportFromModule(currentUser.role, 'negotiations') && (
              <Button variant="outline" size="sm" icon={Download} onClick={handleExport} disabled={userCommissions.length === 0}>
                Exportar
              </Button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <StatCard label="Total Recuperado" value={formatCurrency(totals.totalRecovered)} icon={DollarSign} variant="success" />
          <StatCard label="Total em Comissões" value={formatCurrency(totals.totalCommission)} icon={TrendingUp} variant="primary" />
          <StatCard label="Negociações" value={totals.totalNegotiations.toString()} icon={FileText} variant="default" />
          <StatCard label="Taxa Atual" value={`${commissionRate}%`} icon={Percent} variant="warning" />
        </div>

        <Card className="p-4 mb-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-[16px] font-semibold text-[#202427]">Filtros</h3>
            {hasActiveFilters && <Button variant="ghost" size="sm" onClick={clearFilters}>Limpar Filtros</Button>}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <DateRangePicker
              label="Período"
              startDate={startDate}
              endDate={endDate}
              onStartDateChange={setStartDate}
              onEndDateChange={setEndDate}
            />
            <FloatingLabelSelect label="Usuário" value={selectedUserId} onChange={(e) => setSelectedUserId(e.target.value)}>
              <option value="all">Todos os usuários</option>
              {users.map(user => (
                <option key={user.id} value={user.id}>{user.name}</option>
              ))}
            </FloatingLabelSelect>
          </div>
        </Card>

        {userCommissions.length === 0 ? (
          <EmptyState icon={Users} title="Nenhuma comissão encontrada" description="Não há comissões calculadas para o período e filtros selecionados." />
        ) : (
          <Card>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-gray-200">
                    <th className="text-left p-4 text-[12px] font-bold text-[#202427] uppercase">Usuário</th>
                    <th className="text-right p-4 text-[12px] font-bold text-[#202427] uppercase">Negociações</th>
                    <th className="text-right p-4 text-[12px] font-bold text-[#202427] uppercase">Valor Recuperado</th>
                    <th className="text-right p-4 text-[12px] font-bold text-[#202427] uppercase">Taxa</th>
                    <th className="text-right p-4 text-[12px] font-bold text-[#202427] uppercase">Comissão</th>
                    <th className="text-center p-4 text-[12px] font-bold text-[#202427] uppercase">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {userCommissions.map((uc) => (
                    <tr key={uc.userId} className="border-b border-gray-100 hover:bg-gray-50">
                      <td className="p-4">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-full bg-[#0066ff] text-white flex items-center justify-center text-[14px] font-semibold">
                            {uc.userName.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
                          </div>
                          <div className="font-medium text-[14px] text-[#202427]">{uc.userName}</div>
                        </div>
                      </td>
                      <td className="p-4 text-right text-[14px] text-[#202427]">{uc.totalNegotiations}</td>
                      <td className="p-4 text-right text-[14px] font-semibold text-green-600">{formatCurrency(uc.totalRecovered)}</td>
                      <td className="p-4 text-right text-[14px] text-[#202427]">
                        {editingUserId === uc.userId ? (
                          <div className="flex items-center justify-end gap-2">
                            <input
                              type="number"
                              min={0}
                              max={100}
                              step={0.1}
                              value={editingUserRate}
                              onChange={(e) => setEditingUserRate(parseFloat(e.target.value) || 0)}
                              className="w-20 px-2 py-1 border border-gray-300 rounded-md text-right text-[14px] focus:outline-none focus:ring-2 focus:ring-[#0066ff]"
                              autoFocus
                            />
                            <span>%</span>
                          </div>
                        ) : (
                          <span>{uc.commissionRate}%</span>
                        )}
                      </td>
                      <td className="p-4 text-right text-[14px] font-bold text-[#0066ff]">{formatCurrency(uc.commission)}</td>
                      <td className="p-4">
                        {editingUserId === uc.userId ? (
                          <div className="flex items-center justify-center gap-1">
                            <button onClick={handleSaveUserRate} className="px-2 py-1 bg-green-600 text-white text-[12px] rounded-md hover:bg-green-700 transition" disabled={editingUserRate < 0 || editingUserRate > 100}>Salvar</button>
                            <button onClick={handleCancelEditUserRate} className="px-2 py-1 bg-gray-300 text-gray-700 text-[12px] rounded-md hover:bg-gray-400 transition">Cancelar</button>
                          </div>
                        ) : (
                          <div className="flex items-center justify-center">
                            <button onClick={() => handleEditUserRate(uc.userId, uc.commissionRate)} className="p-2 text-gray-600 hover:text-[#0066ff] hover:bg-blue-50 rounded-md transition" title="Editar taxa">
                              <Edit2 className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-gray-50 font-bold">
                    <td className="p-4 text-[14px] text-[#202427]">TOTAL</td>
                    <td className="p-4 text-right text-[14px] text-[#202427]">{totals.totalNegotiations}</td>
                    <td className="p-4 text-right text-[14px] text-green-600">{formatCurrency(totals.totalRecovered)}</td>
                    <td className="p-4"></td>
                    <td className="p-4 text-right text-[14px] text-[#0066ff]">{formatCurrency(totals.totalCommission)}</td>
                    <td className="p-4"></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>

      <Modal isOpen={showConfigModal} onClose={() => setShowConfigModal(false)} title="Configurar Taxa de Comissão Padrão">
        <div className="space-y-4">
          <p className="text-[14px] text-[#71717a]">Defina a taxa de comissão padrão aplicada sobre os valores recuperados nas negociações.</p>
          <FloatingLabelInput
            label="Taxa de Comissão (%)"
            type="number"
            value={tempCommissionRate}
            onChange={(e) => setTempCommissionRate(parseFloat(e.target.value) || 0)}
          />
          <div className="bg-blue-50 border border-blue-200 rounded-md p-3">
            <p className="text-[14px] text-blue-900">
              <strong>Exemplo:</strong> Com uma taxa de {tempCommissionRate}%, um valor recuperado de {formatCurrency(10000)} gerará uma comissão de {formatCurrency(10000 * tempCommissionRate / 100)}.
            </p>
          </div>
        </div>
        <ModalFooter
          onCancel={() => setShowConfigModal(false)}
          cancelLabel="Cancelar"
          onConfirm={handleSaveCommissionRate}
          confirmLabel="Salvar"
          confirmDisabled={tempCommissionRate < 0 || tempCommissionRate > 100}
        />
      </Modal>
    </div>
  );
}