'use client';

import { useState, useMemo, useEffect } from 'react';
import { User } from '@/types';
import { UserCommission, CommissionConfig, CommissionTier } from '@/features/commissions/types';
import { commissionsService } from '@/features/commissions/services/commissions.service';
import { usersService } from '@/features/users/services/users.service';
import { canExportFromModule } from '@/lib/utils/permissions';
import { formatCurrency } from '@/lib/utils/formatters';
import { Download, DollarSign, TrendingUp, Users, FileText, Edit2, Plus, X, Settings, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { StatCard } from '@/components/ui/StatCard';
import { PageShell, PageBar, PageScrollArea } from '@/components/layout/PageShell';
import { EmptyState } from '@/components/ui/EmptyState';
import { FloatingLabelInput, FloatingLabelSelect } from '@/components/ui/FloatingLabelInput';
import { Modal, ModalFooter } from '@/components/ui/Modal';
import { toast } from 'sonner';
import { downloadCsv } from '@/lib/utils/csv';
import { auditService } from '@/features/audit/services/audit.service';

interface CommissionsProps {
  currentUser: User;
}

// Comissão é paga por mês fechado — o filtro é por Mês + Ano (não por dia).
const MONTHS = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];
const FIRST_YEAR = 2026;

// "15 dias", "3 meses", "1 ano" — como a tabela da cobrança fala das faixas.
function prazoLabel(dias: number): string {
  if (dias > 0 && dias % 365 === 0) return dias === 365 ? '1 ano' : `${dias / 365} anos`;
  if (dias >= 60 && dias % 30 === 0) return `${dias / 30} meses`;
  return dias === 1 ? '1 dia' : `${dias} dias`;
}

function faixaLabel(tiers: CommissionTier[], index: number): string {
  const tier = tiers[index];
  if (tier.maxDays != null) return `até ${prazoLabel(tier.maxDays)}`;
  const anterior = tiers[index - 1]?.maxDays;
  return anterior != null ? `mais de ${prazoLabel(anterior)}` : 'qualquer atraso';
}

const fmtPercent = (n: number) => `${Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`;

// Faixas em edição: texto livre nos inputs, convertido ao salvar.
interface TierDraft { maxDays: string; percent: string }

export function Commissions({ currentUser }: CommissionsProps) {
  const isOperator = currentUser.role === 'operador';
  // 'dev' entrou em 14/08/2026: PUT /commissions/rules sempre aceitou
  // @Roles('ADMIN','DEV','MANAGER'), mas esta checagem listava só admin e gestor —
  // então o bloco "Regras por Método de Pagamento" simplesmente não aparecia para
  // quem tem acesso total ao sistema, sem nenhuma mensagem explicando.
  const podeGerenciarRegras = ['admin', 'gestor', 'dev'].includes(currentUser.role);

  const [users, setUsersState] = useState<User[]>([]);
  const [userCommissions, setUserCommissions] = useState<UserCommission[]>([]);
  const [config, setConfig] = useState<CommissionConfig | null>(null);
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

  // Modal da regra (faixas por atraso + dupla)
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [tierDrafts, setTierDrafts] = useState<TierDraft[]>([]);
  const [partnerDraft, setPartnerDraft] = useState('');
  const [shareDraft, setShareDraft] = useState('');
  const [isSavingConfig, setIsSavingConfig] = useState(false);

  const fetchData = async () => {
    setIsLoading(true);
    try {
      const params: Record<string, string> = {};
      if (startDate) params.startDate = startDate;
      if (endDate) params.endDate = endDate;
      if (selectedUserId !== 'all') params.userId = selectedUserId;
      const [commissionsData, configData] = await Promise.all([
        commissionsService.list(params),
        // Regra só para quem a vê e gerencia (VULN-008): para o operador a API
        // responde 403, e no Promise.all isso derrubaria a tela de comissões dele.
        podeGerenciarRegras ? commissionsService.getConfig() : Promise.resolve(null),
      ]);
      setUserCommissions(commissionsData);
      setConfig(configData);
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
      ['Usuário', 'Negociações', 'Valor Recuperado', 'Faixa Média (%)', 'Comissão Própria', 'Comissão como Dupla', 'Comissão Total'],
      ...userCommissions.map(uc =>
        [uc.userName, uc.totalNegotiations, uc.totalRecovered.toFixed(2), uc.effectiveRate.toFixed(2), uc.ownCommission.toFixed(2), uc.partnerCommission.toFixed(2), uc.commission.toFixed(2)]
      ),
      ['', '', '', '', '', '', ''],
      ['TOTAL', totals.totalNegotiations, totals.totalRecovered.toFixed(2), '', '', '', totals.totalCommission.toFixed(2)],
    ], ',');
    auditService.create({ action: 'Exportar', module: 'comissões', details: `Exportou as comissões de ${userCommissions.length} usuário(s)` });
  };

  const openConfig = () => {
    if (!config) return;
    setTierDrafts(config.tiers.map(t => ({ maxDays: t.maxDays == null ? '' : String(t.maxDays), percent: String(t.percent) })));
    setPartnerDraft(config.partnerUserId ?? '');
    setShareDraft(String(config.negotiatorShare));
    setShowConfigModal(true);
  };

  const updateTier = (index: number, field: keyof TierDraft, value: string) =>
    setTierDrafts(prev => prev.map((t, i) => (i === index ? { ...t, [field]: value } : t)));

  // Nova faixa entra antes da última, que é sempre a "mais de ..." sem limite.
  const addTier = () =>
    setTierDrafts(prev => [...prev.slice(0, -1), { maxDays: '', percent: '' }, prev[prev.length - 1]]);

  const removeTier = (index: number) => setTierDrafts(prev => prev.filter((_, i) => i !== index));

  const handleSaveConfig = async () => {
    const tiers = tierDrafts.map((t, i) => ({
      maxDays: i === tierDrafts.length - 1 ? null : parseInt(t.maxDays, 10),
      percent: parseFloat(t.percent.replace(',', '.')),
    }));
    const negotiatorShare = parseFloat(shareDraft.replace(',', '.'));
    if (tiers.some(t => isNaN(t.percent) || (t.maxDays !== null && isNaN(t.maxDays)))) {
      toast.error('Preencha os dias e o percentual de todas as faixas');
      return;
    }
    if (isNaN(negotiatorShare) || negotiatorShare < 0 || negotiatorShare > 100) {
      toast.error('A parte de quem negociou deve estar entre 0% e 100%');
      return;
    }
    setIsSavingConfig(true);
    try {
      const saved = await commissionsService.saveConfig({ tiers, partnerUserId: partnerDraft || null, negotiatorShare });
      setConfig(saved);
      setShowConfigModal(false);
      toast.success('Regra de comissão salva. Vale para os próximos acordos.');
      await fetchData();
    } catch (err) {
      // O client da API já traduz a resposta de erro para uma mensagem amigável.
      toast.error(err instanceof Error && err.message ? err.message : 'Erro ao salvar a regra de comissão');
    } finally {
      setIsSavingConfig(false);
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

      {/* Regra de comissão (admin/gestor/dev): faixas por atraso + dupla */}
      {podeGerenciarRegras && config && (
        <Card className="p-4 mb-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Settings className="w-4 h-4 text-text-secondary" />
              <h3 className="text-body-lg text-text-primary">Regra de Comissão</h3>
            </div>
            <Button variant="outline" size="sm" icon={Edit2} onClick={openConfig}>
              Editar
            </Button>
          </div>
          <p className="text-body-md text-text-secondary mb-3">
            Percentual sobre o valor recebido, pelo tempo de atraso da parcela mais antiga renegociada no dia do acordo.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <table className="w-full">
              <thead>
                <tr className="border-b border-light-400">
                  <th className="text-left p-2 text-text-secondary text-label-bold uppercase tracking-wider">Atraso</th>
                  <th className="text-right p-2 text-text-secondary text-label-bold uppercase tracking-wider">Comissão</th>
                </tr>
              </thead>
              <tbody>
                {config.tiers.map((tier, i) => (
                  <tr key={i} className="border-b border-light-400">
                    <td className="p-2 text-body-md text-text-primary">{faixaLabel(config.tiers, i)}</td>
                    <td className="p-2 text-right text-body-md-semi text-brand">{fmtPercent(tier.percent)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="border border-light-400 rounded-sm p-3 self-start">
              <p className="text-label-bold uppercase tracking-wider text-text-secondary mb-2">Dupla</p>
              {config.partnerUserId ? (
                <>
                  <p className="text-body-md text-text-primary">Quem negociou: <strong>{fmtPercent(config.negotiatorShare)}</strong></p>
                  <p className="text-body-md text-text-primary">
                    {config.partnerName ?? 'Dupla'}: <strong>{fmtPercent(Math.round((100 - config.negotiatorShare) * 100) / 100)}</strong>
                  </p>
                  <p className="text-caption text-text-secondary mt-2">
                    Quando {config.partnerName ?? 'a dupla'} negocia, fica com 100%.
                  </p>
                </>
              ) : (
                <p className="text-body-md text-status-red">
                  Nenhuma dupla definida: quem negocia fica com 100% da comissão. Clique em Editar para escolher.
                </p>
              )}
            </div>
          </div>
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
                  <th className="text-right p-4 text-text-secondary text-label-bold uppercase tracking-wider" title="Percentual médio da faixa de atraso nas negociações da pessoa, antes da divisão da dupla">Faixa Média</th>
                  <th className="text-right p-4 text-text-secondary text-label-bold uppercase tracking-wider">Própria</th>
                  <th className="text-right p-4 text-text-secondary text-label-bold uppercase tracking-wider" title="Parte recebida como dupla nas negociações de outras pessoas">Como Dupla</th>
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
                    <td className="p-4 text-right text-body-md text-text-primary">{uc.totalNegotiations > 0 ? `${uc.effectiveRate.toFixed(2)}%` : '—'}</td>
                    <td className="p-4 text-right text-body-md text-text-primary">{formatCurrency(uc.ownCommission)}</td>
                    <td className="p-4 text-right text-body-md text-text-primary">{formatCurrency(uc.partnerCommission)}</td>
                    <td className="p-4 text-right text-body-md-bold text-brand">{formatCurrency(uc.commission)}</td>
                  </tr>
                ))}
                <tr className="bg-light-200 text-body-md-bold">
                  <td className="p-4 text-body-md text-text-primary">TOTAL</td>
                  <td className="p-4 text-right text-body-md text-text-primary">{totals.totalNegotiations}</td>
                  <td className="p-4 text-right text-body-md text-status-green">{formatCurrency(totals.totalRecovered)}</td>
                  <td className="p-4" />
                  <td className="p-4" />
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

      {/* Modal: editar a regra de comissão */}
      <Modal
        isOpen={showConfigModal}
        onClose={() => setShowConfigModal(false)}
        title="Editar Regra de Comissão"
        size="lg"
      >
        <div className="space-y-4">
          <p className="text-body-md text-text-secondary">
            As mudanças valem para os acordos fechados a partir de agora. Os já fechados mantêm a regra do dia.
          </p>

          <div>
            <p className="text-label-bold uppercase tracking-wider text-text-secondary mb-2">Faixas por tempo de atraso</p>
            <div className="space-y-2">
              {tierDrafts.map((tier, i) => {
                const ultima = i === tierDrafts.length - 1;
                const anterior = tierDrafts[i - 1]?.maxDays;
                return (
                  <div key={i} className="grid grid-cols-[1fr_1fr_auto] gap-3 items-center">
                    {ultima ? (
                      <p className="text-body-md text-text-primary px-1">
                        Mais de {anterior ? prazoLabel(parseInt(anterior, 10) || 0) : '…'}
                      </p>
                    ) : (
                      <FloatingLabelInput
                        label="Até (dias)"
                        type="number"
                        min="0"
                        step="1"
                        value={tier.maxDays}
                        onChange={(e) => updateTier(i, 'maxDays', e.target.value)}
                      />
                    )}
                    <FloatingLabelInput
                      label="Comissão (%)"
                      type="number"
                      min="0"
                      max="100"
                      step="0.01"
                      value={tier.percent}
                      onChange={(e) => updateTier(i, 'percent', e.target.value)}
                    />
                    <button
                      type="button"
                      onClick={() => removeTier(i)}
                      disabled={ultima || tierDrafts.length <= 1}
                      className="p-2 text-text-secondary hover:text-status-red hover:bg-status-red/10 rounded-sm transition disabled:opacity-30 disabled:pointer-events-none"
                      title={ultima ? 'A última faixa (sem limite) é obrigatória' : 'Remover faixa'}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
            <Button variant="ghost" size="sm" icon={Plus} onClick={addTier} className="mt-2">
              Adicionar faixa
            </Button>
          </div>

          <div className="border-t pt-4">
            <p className="text-label-bold uppercase tracking-wider text-text-secondary mb-2">Dupla</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FloatingLabelSelect label="Faz dupla com quem negocia" value={partnerDraft} onChange={(e) => setPartnerDraft(e.target.value)}>
                <option value="">Ninguém (quem negocia fica com 100%)</option>
                {/* Só a Cobrança, igual ao filtro de Usuário. A dupla já salva continua na
                    lista mesmo se a pessoa mudou de setor, para o select não aparecer vazio. */}
                {users
                  .filter(u => collectionUsers.includes(u) || u.id === partnerDraft)
                  .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
                  .map(user => (
                  <option key={user.id} value={user.id}>{user.name}</option>
                ))}
              </FloatingLabelSelect>
              <FloatingLabelInput
                label="Parte de quem negociou (%)"
                type="number"
                min="0"
                max="100"
                step="0.01"
                value={shareDraft}
                onChange={(e) => setShareDraft(e.target.value)}
                disabled={!partnerDraft}
              />
            </div>
            {partnerDraft && !isNaN(parseFloat(shareDraft)) && (
              <p className="text-caption text-text-secondary mt-2">
                A dupla fica com {fmtPercent(Math.round((100 - parseFloat(shareDraft)) * 100) / 100)}.
              </p>
            )}
          </div>

          {tierDrafts.length > 0 && !isNaN(parseFloat(tierDrafts[0].percent)) && (
            <div className="bg-status-info/10 border border-status-info rounded-sm p-3">
              <p className="text-body-md text-black">
                <strong>Exemplo:</strong> {formatCurrency(10000)} recebidos de uma dívida na primeira faixa geram{' '}
                {formatCurrency(10000 * parseFloat(tierDrafts[0].percent) / 100)} de comissão
                {partnerDraft && !isNaN(parseFloat(shareDraft))
                  ? ` — ${formatCurrency(100 * parseFloat(tierDrafts[0].percent) * parseFloat(shareDraft) / 100)} para quem negociou e o resto para a dupla.`
                  : '.'}
              </p>
            </div>
          )}
        </div>
        <ModalFooter>
          <Button variant="outline" icon={X} onClick={() => setShowConfigModal(false)}>Cancelar</Button>
          <Button variant="primary" onClick={handleSaveConfig} disabled={isSavingConfig}>
            {isSavingConfig ? 'Salvando…' : 'Salvar'}
          </Button>
        </ModalFooter>
      </Modal>
    </PageShell>
  );
}
