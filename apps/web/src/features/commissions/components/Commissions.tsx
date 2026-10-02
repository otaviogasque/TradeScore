'use client';

import { useState, useMemo, useEffect } from 'react';
import { User } from '@/types';
import { CommissionRule, UserCommission, CommissionFilters } from '@/features/commissions/types';
import { commissionsService } from '@/features/commissions/services/commissions.service';
import { usersService } from '@/features/users/services/users.service';
import { canExportFromModule } from '@/lib/utils/permissions';
import { formatCurrency } from '@/lib/utils/formatters';
import { Download, DollarSign, TrendingUp, Users, FileText, Edit2, Plus, X, Settings } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { StatCard } from '@/components/ui/StatCard';
import { PageShell, PageBar, PageScrollArea } from '@/components/layout/PageShell';
import { EmptyState } from '@/components/ui/EmptyState';
import { FloatingLabelInput, FloatingLabelSelect } from '@/components/ui/FloatingLabelInput';
import { Modal, ModalFooter } from '@/components/ui/Modal';
import { toast } from 'sonner';
import { downloadCsv } from '@/lib/utils/csv';

interface CommissionsProps {
  currentUser: User;
}

// Comissão é paga por mês fechado — o filtro é por Mês + Ano (não por dia).
const MONTHS = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];
const FIRST_YEAR = 2026;

export function Commissions({ currentUser }: CommissionsProps) {
  const isOperator = currentUser.role === 'operador';
  // 'dev' entrou em 14/08/2026: PUT /commissions/rules sempre aceitou
  // @Roles('ADMIN','DEV','MANAGER'), mas esta checagem listava só admin e gestor —
  // então o bloco "Regras por Método de Pagamento" simplesmente não aparecia para
  // quem tem acesso total ao sistema, sem nenhuma mensagem explicando.
  const podeGerenciarRegras = ['admin', 'gestor', 'dev'].includes(currentUser.role);

  const [users, setUsersState] = useState<User[]>([]);
  const [userCommissions, setUserCommissions] = useState<UserCommission[]>([]);
  const [rules, setRules] = useState<CommissionRule[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  // Filtro por período = Mês + Ano. startDate/endDate (enviados à API) são
  // derivados desses dois campos. '' = "Todos".
  const [selectedMonth, setSelectedMonth] = useState<string>('');
  const [selectedYear, setSelectedYear] = useState<string>('');
  const [selectedUserId, setSelectedUserId] = useState<string>('all');

  const yearOptions = useMemo(() => {
    const current = new Date().getFullYear();
    const years: number[] = [];
    for (let y = FIRST_YEAR; y <= Math.max(current, FIRST_YEAR); y++) years.push(y);
    return years;
  }, []);

  // Deriva o intervalo de datas do mês/ano escolhidos: mês+ano = mês fechado;
  // só ano = ano inteiro; sem ano = sem filtro de período.
  useEffect(() => {
    if (!selectedYear) { setStartDate(''); setEndDate(''); return; }
    const y = parseInt(selectedYear, 10);
    if (selectedMonth === '') {
      setStartDate(`${y}-01-01`);
      setEndDate(`${y}-12-31`);
      return;
    }
    const m = parseInt(selectedMonth, 10);
    const lastDay = new Date(y, m + 1, 0).getDate();
    const mm = String(m + 1).padStart(2, '0');
    setStartDate(`${y}-${mm}-01`);
    setEndDate(`${y}-${mm}-${String(lastDay).padStart(2, '0')}`);
  }, [selectedMonth, selectedYear]);

  // Modal de regra
  const [showRuleModal, setShowRuleModal] = useState(false);
  const [editingRule, setEditingRule] = useState<CommissionRule | null>(null);
  const [rulePaymentMethod, setRulePaymentMethod] = useState('');
  const [rulePercentageStr, setRulePercentageStr] = useState<string>('5');
  const rulePercentage = parseFloat(rulePercentageStr) || 0;
  const [isSavingRule, setIsSavingRule] = useState(false);
  // Formas de pagamento que existem nos títulos — origem do select do modal de regra.
  // Carregadas uma vez; não mudam com os filtros de mês/ano/usuário.
  const [methodsInUse, setMethodsInUse] = useState<string[]>([]);

  useEffect(() => {
    // Só alimenta o cadastro de regra; a API recusa quem não gerencia regras.
    if (!podeGerenciarRegras) return;
    commissionsService.listPaymentMethodsInUse()
      .then(setMethodsInUse)
      .catch(err => {
        // Não engolir: sem a lista o select fica vazio e parece que não há forma de
        // pagamento nenhuma cadastrada, quando o que houve foi falha de carga.
        console.error('GET /commissions/rules/payment-methods falhou:', err);
        setMethodsInUse([]);
      });
  }, [podeGerenciarRegras]);

  const fetchData = async () => {
    setIsLoading(true);
    try {
      const params: Record<string, string> = {};
      if (startDate) params.startDate = startDate;
      if (endDate) params.endDate = endDate;
      if (selectedUserId !== 'all') params.userId = selectedUserId;
      const [commissionsData, rulesData] = await Promise.all([
        commissionsService.list(params),
        // Regras só para quem as vê e gerencia (VULN-008): para o operador a API
        // responde 403, e no Promise.all isso derrubaria a tela de comissões dele.
        podeGerenciarRegras ? commissionsService.listRules() : Promise.resolve([]),
      ]);
      setUserCommissions(commissionsData);
      setRules(rulesData);
      setLoadFailed(false);
    } catch (err) {
      // Não engolir: a falha caía no estado vazio ("Nenhuma comissão
      // encontrada"), indistinguível de "não há comissão no período" — e numa
      // tela sobre remuneração essa ambiguidade faz o usuário concluir que não
      // ganhou nada. Antes era `catch {}` com o comentário "silently fail".
      console.error('Falha ao carregar comissões:', err);
      setUserCommissions([]);
      setLoadFailed(true);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!isOperator) usersService.listAll().then(data => setUsersState(data)).catch(() => {});
  }, [isOperator]);

  useEffect(() => {
    fetchData();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startDate, endDate, selectedUserId]);

  // Só usuários do setor de Cobrança aparecem no filtro — comissão é sobre
  // negociações, e quem negocia é a Cobrança. Compara sem acento/caixa
  // ('Cobrança' e 'cobranca' contam igual).
  const normalizeDept = (d?: string) =>
    (d ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  const collectionUsers = useMemo(
    () => users.filter(u => normalizeDept(u.department) === 'cobranca'),
    [users],
  );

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
    // downloadCsv escapa cada célula — ver lib/utils/csv.ts (CSV injection).
    downloadCsv(`comissoes_${new Date().toISOString().split('T')[0]}.csv`, [
      ['Usuário', 'Negociações', 'Valor Recuperado', 'Taxa Efetiva (%)', 'Comissão'],
      ...userCommissions.map(uc =>
        [uc.userName, uc.totalNegotiations, uc.totalRecovered.toFixed(2), uc.effectiveRate.toFixed(2), uc.commission.toFixed(2)]
      ),
      ['', '', '', '', ''],
      ['TOTAL', totals.totalNegotiations, totals.totalRecovered.toFixed(2), '', totals.totalCommission.toFixed(2)],
    ], ',');
  };

  const openNewRule = () => {
    setEditingRule(null);
    setRulePaymentMethod('');
    setRulePercentageStr('');
    setShowRuleModal(true);
  };

  const openEditRule = (rule: CommissionRule) => {
    setEditingRule(rule);
    setRulePaymentMethod(rule.paymentMethod);
    setRulePercentageStr(String(Number(rule.percentage)));
    setShowRuleModal(true);
  };

  const handleSaveRule = async () => {
    if (!rulePaymentMethod.trim()) {
      toast.error('Informe o método de pagamento');
      return;
    }
    if (rulePercentage < 0 || rulePercentage > 100) {
      toast.error('Percentual deve ser entre 0 e 100');
      return;
    }
    setIsSavingRule(true);
    try {
      await commissionsService.upsertRule(rulePaymentMethod.trim(), rulePercentage);
      toast.success(`Regra para "${rulePaymentMethod}" salva com sucesso`);
      setShowRuleModal(false);
      await fetchData();
    } catch {
      toast.error('Erro ao salvar regra de comissão');
    } finally {
      setIsSavingRule(false);
    }
  };

  const clearFilters = () => {
    setSelectedMonth('');
    setSelectedYear('');
    setSelectedUserId('all');
  };

  const hasActiveFilters = !!selectedMonth || !!selectedYear || selectedUserId !== 'all';

  return (
    <PageShell className="max-w-[1400px] mx-auto w-full">
      {/* Header */}
      <PageBar className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-heading-xl text-black mb-1">
            {isOperator ? 'Minhas Comissões' : 'Comissões'}
          </h1>
          <p className="text-body-md text-text-secondary">
            {isOperator
              ? 'Visualize suas comissões por negociação'
              : 'Visualize e gerencie as comissões por operador'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canExportFromModule(currentUser.role, 'negotiations') && (
            <Button variant="outline" size="sm" icon={Download} onClick={handleExport} disabled={userCommissions.length === 0}>
              Exportar
            </Button>
          )}
        </div>
      </PageBar>

      {/* Comissões tem duas tabelas e seções empilhadas: em vez de eleger uma
          para rolar, o cabeçalho fica fixo e todo o conteúdo rola junto. */}
      <PageScrollArea>
      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <StatCard label="Total Recuperado" value={formatCurrency(totals.totalRecovered)} icon={DollarSign} variant="success" />
        <StatCard label="Total em Comissões" value={formatCurrency(totals.totalCommission)} icon={TrendingUp} variant="primary" />
        <StatCard label="Negociações" value={totals.totalNegotiations.toString()} icon={FileText} variant="default" />
      </div>

      {/* Regras de Comissão (admin/gestor) */}
      {podeGerenciarRegras && (
        <Card className="p-4 mb-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Settings className="w-4 h-4 text-text-secondary" />
              <h3 className="text-body-lg text-text-primary">Regras por Método de Pagamento</h3>
            </div>
            <Button variant="primary" size="sm" icon={Plus} onClick={openNewRule}>
              Nova Regra
            </Button>
          </div>
          {rules.length === 0 ? (
            <p className="text-body-md text-text-secondary text-center py-4">
              Nenhuma regra configurada. Clique em &quot;Nova Regra&quot; para adicionar.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-light-400">
                    <th className="text-left p-3 text-text-secondary text-label-bold uppercase tracking-wider">Método de Pagamento</th>
                    <th className="text-right p-3 text-text-secondary text-label-bold uppercase tracking-wider">Percentual (%)</th>
                    <th className="text-center p-3 text-text-secondary text-label-bold uppercase tracking-wider">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {rules.map((rule) => (
                    <tr key={rule.id} className="border-b border-light-400 hover:bg-light-200">
                      <td className="p-3 text-body-md text-text-primary">{rule.paymentMethod}</td>
                      <td className="p-3 text-right text-body-md-semi text-brand">{Number(rule.percentage).toFixed(2)}%</td>
                      <td className="p-3 text-center">
                        <button
                          onClick={() => openEditRule(rule)}
                          className="p-2 text-text-secondary hover:text-brand hover:bg-brand/10 rounded-sm transition"
                          title="Editar regra"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* Filtros + tabela num card SÓ. Eram dois cards separados; aqui não uso o
          TableFrame porque esta tela rola inteira (duas tabelas + seções empilhadas),
          então não há altura definida para um scroll interno — a junção é só de card.
          Os estados de carregando/vazio ficam DENTRO deste card, abaixo dos filtros:
          se substituíssem o card, esconderiam os filtros que zeraram o resultado. */}
      <Card padding="none" className="mb-6 overflow-hidden">
        <div className="p-4">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-body-lg text-text-primary">Filtros</h3>
          {hasActiveFilters && <Button variant="ghost" size="sm" onClick={clearFilters}>Limpar Filtros</Button>}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <FloatingLabelSelect label="Mês" value={selectedMonth} onChange={(e) => setSelectedMonth(e.target.value)}>
            <option value="">Todos os meses</option>
            {MONTHS.map((name, idx) => (
              <option key={name} value={String(idx)}>{name}</option>
            ))}
          </FloatingLabelSelect>
          <FloatingLabelSelect label="Ano" value={selectedYear} onChange={(e) => setSelectedYear(e.target.value)}>
            <option value="">Todos os anos</option>
            {yearOptions.map(year => (
              <option key={year} value={String(year)}>{year}</option>
            ))}
          </FloatingLabelSelect>
          {!isOperator && (
            <FloatingLabelSelect label="Usuário" value={selectedUserId} onChange={(e) => setSelectedUserId(e.target.value)}>
              <option value="all">Todos os usuários</option>
              {collectionUsers.map(user => (
                <option key={user.id} value={user.id}>{user.name}</option>
              ))}
            </FloatingLabelSelect>
          )}
        </div>
        </div>

        {/* Tabela de comissões por operador */}
        <div className="border-t border-light-400">
        {isLoading ? (
        <div className="flex items-center justify-center h-40">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-brand" />
        </div>
      ) : loadFailed ? (
        // Falha de carga NÃO pode se disfarçar de "nenhuma comissão no período":
        // as duas situações pedem ação diferente de quem está olhando.
        <div className="flex items-center justify-between gap-3 p-4">
          <p className="text-body-md text-text-primary">
            Não foi possível carregar as comissões. Os valores abaixo não estão disponíveis.
          </p>
          <Button variant="outline" size="sm" onClick={fetchData}>Tentar novamente</Button>
        </div>
      ) : userCommissions.length === 0 ? (
        <EmptyState icon={Users} title="Nenhuma comissão encontrada" description="Não há comissões calculadas para o período e filtros selecionados." />
      ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-light-400">
                  <th className="text-left p-4 text-text-secondary text-label-bold uppercase tracking-wider">Usuário</th>
                  <th className="text-right p-4 text-text-secondary text-label-bold uppercase tracking-wider">Negociações</th>
                  <th className="text-right p-4 text-text-secondary text-label-bold uppercase tracking-wider">Valor Recuperado</th>
                  <th className="text-right p-4 text-text-secondary text-label-bold uppercase tracking-wider">Taxa Efetiva</th>
                  <th className="text-right p-4 text-text-secondary text-label-bold uppercase tracking-wider">Comissão</th>
                </tr>
              </thead>
              <tbody>
                {userCommissions.map((uc) => (
                  <tr key={uc.userId} className="border-b border-light-400 hover:bg-light-200">
                    <td className="p-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-brand text-white flex items-center justify-center text-body-md-semi">
                          {uc.userName.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
                        </div>
                        <div className=" text-body-md text-text-primary">{uc.userName}</div>
                      </div>
                    </td>
                    <td className="p-4 text-right text-body-md text-text-primary">{uc.totalNegotiations}</td>
                    <td className="p-4 text-right text-body-md-semi text-status-green">{formatCurrency(uc.totalRecovered)}</td>
                    <td className="p-4 text-right text-body-md text-text-primary">{uc.effectiveRate.toFixed(2)}%</td>
                    <td className="p-4 text-right text-body-md-bold text-brand">{formatCurrency(uc.commission)}</td>
                  </tr>
                ))}
                <tr className="bg-light-200 text-body-md-bold">
                  <td className="p-4 text-body-md text-text-primary">TOTAL</td>
                  <td className="p-4 text-right text-body-md text-text-primary">{totals.totalNegotiations}</td>
                  <td className="p-4 text-right text-body-md text-status-green">{formatCurrency(totals.totalRecovered)}</td>
                  <td className="p-4" />
                  <td className="p-4 text-right text-body-md text-brand">{formatCurrency(totals.totalCommission)}</td>
                </tr>
              </tbody>
            </table>
          </div>
      )}
        </div>
      </Card>

      </PageScrollArea>

      {/* Modal: adicionar / editar regra */}
      <Modal
        isOpen={showRuleModal}
        onClose={() => setShowRuleModal(false)}
        title={editingRule ? 'Editar Regra de Comissão' : 'Nova Regra de Comissão'}
      >
        <div className="space-y-4">
          <p className="text-body-md text-text-secondary">
            Configure o percentual de comissão aplicado sobre o valor recuperado para o método de pagamento selecionado.
          </p>
          {/* Select, não texto livre. Era texto livre e deixou entrar "PIx" e
              "aaaaaaaaa" — regras que nunca casam com pagamento nenhum. As opções
              vêm das formas que EXISTEM em títulos financeiros, já deduplicadas por
              grafia no backend (48 valores crus -> 25 opções).
              Ao editar, o campo fica travado: a forma de pagamento é a identidade da
              regra, então trocá-la seria criar outra. */}
          {editingRule ? (
            <FloatingLabelInput
              label="Método de Pagamento"
              type="text"
              value={rulePaymentMethod}
              onChange={() => {}}
              disabled
            />
          ) : (
            <FloatingLabelSelect
              label="Método de Pagamento"
              value={rulePaymentMethod}
              onChange={(e) => setRulePaymentMethod(e.target.value)}
              required
            >
              <option value="">Selecione…</option>
              {methodsInUse.map(m => (
                <option key={m} value={m}>{m}</option>
              ))}
            </FloatingLabelSelect>
          )}
          {!editingRule && methodsInUse.length === 0 && (
            <p className="text-caption text-status-red">
              Nenhuma forma de pagamento encontrada nos títulos financeiros — não é
              possível cadastrar regra sem ela.
            </p>
          )}
          <FloatingLabelInput
            label="Percentual de Comissão (%)"
            type="number"
            min="0"
            max="100"
            step="0.01"
            value={rulePercentageStr}
            onChange={(e) => {
              const num = parseFloat(e.target.value);
              setRulePercentageStr(!isNaN(num) && num > 100 ? '100' : e.target.value);
            }}
          />
          {rulePercentage > 0 && (
            <div className="bg-status-info/10 border border-status-info rounded-sm p-3">
              <p className="text-body-md text-black">
                <strong>Exemplo:</strong> Valor recuperado de {formatCurrency(10000)} via {rulePaymentMethod || '…'} gera comissão de{' '}
                {formatCurrency(10000 * rulePercentage / 100)} ({rulePercentage}%).
              </p>
            </div>
          )}
        </div>
        <ModalFooter>
          <Button variant="outline" icon={X} onClick={() => setShowRuleModal(false)}>Cancelar</Button>
          <Button
            variant="primary"
            onClick={handleSaveRule}
            disabled={isSavingRule || !rulePaymentMethod.trim() || rulePercentage < 0 || rulePercentage > 100}
          >
            {isSavingRule ? 'Salvando…' : 'Salvar'}
          </Button>
        </ModalFooter>
      </Modal>
    </PageShell>
  );
}
