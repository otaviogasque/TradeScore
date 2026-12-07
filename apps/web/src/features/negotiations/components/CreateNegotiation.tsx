'use client';

import { useState, useMemo, useEffect } from 'react';
import { User, Customer, PaymentMethod } from '@/types';
import { auditService } from '@/features/audit/services/audit.service';
import { toast } from 'sonner';
import { paymentMethodsService } from '@/features/payments/services/payment-methods.service';
import { billingService } from '@/features/payments/services/billing.service';
import { PaypalCurrency } from '@/features/payments/types/charge.types';
import { negotiationsService } from '@/features/negotiations/services/negotiations.service';
import { financialTitlesService } from '@/features/customers/services/financial-titles.service';
import { FinancialTitle, Installment } from '@/features/customers/types/customer.types';
import { validateNegotiationSimulation, NegotiationFormErrors } from '@/features/negotiations/schemas/negotiation-schema';
import { formatCurrency, formatDate, formatDateOnly, isDueTodayOrLater } from '@/lib/utils/formatters';
import { ArrowLeft, Plus, X, Save, Link as LinkIcon, Copy } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { AddPaymentMethodModal } from './AddPaymentMethodModal';
import { PaymentSimulationsTable, HARD_DISCOUNT_CAP } from './PaymentSimulationsTable';
import {
  PaymentSimulation,
  buildChargePlanItems,
  createFx,
  createSimulation,
  addEntranceSimulation,
  updateSimulations,
  removeSimulation,
  ENTRANCE_MODAL_HINT,
  GenerateChargesResult,
  deferredBoletosNotice,
} from '../utils/payment-simulation';
import { useFxRates } from '../hooks/useFxRates';
import { platformOfPaymentMethod } from '@/features/customers/utils/collection-platform';
import { NegotiationNotes } from './NegotiationNotes';
import { settingsService } from '@/features/settings/services/settings.service';
import { campaignsService } from '@/features/campaigns/services/campaigns.service';
import { Campaign } from '@/features/campaigns/types/campaign.types';
import { FloatingLabelSelect, FloatingLabelTextarea } from '@/components/ui/FloatingLabelInput';
import { OBSERVACAO_MAX } from '@/lib/utils/observacao';
import { needsInstallmentsApproval, requiresInstallmentsApproval } from '@/features/negotiations/utils/installments-approval';

interface CreateNegotiationProps {
  customer: Customer;
  currentUser: User;
  onBack: () => void;
  onNavigateToLinks?: (negotiationId: string) => void;
  /**
   * 'antecipacao': aberto pelo botão "Adiantar Parcelas" da tela Antecipação.
   * Mesmo fluxo de negociação (simulação, rascunho, links), mas a lista mostra só
   * as parcelas A VENCER — é o aluno em dia pagando antes do vencimento. O
   * backend já aceita parcela PENDING numa negociação (CreateNegotiationsUseCase).
   */
  mode?: 'renegociacao' | 'antecipacao';
}

// Limite padrão de aprovação automática (%), alinhado ao default do backend
// (resolveMaxDiscountPercent). Sobrescrito pela config global max_discount_percent.
const DEFAULT_AUTO_APPROVAL_LIMIT = 15;
const DEFAULT_MAX_PROPOSED_PERCENT = 120;

const OPEN_INSTALLMENT_STATUSES: Installment['status'][] = ['PENDING', 'OVERDUE'];

// Checkbox de seleção de parcela: 20px (o padrão do navegador é ~13px, alvo
// pequeno demais para marcar parcela por parcela numa lista longa).
const CHECKBOX_PARCELA = 'w-5 h-5 align-middle accent-[#0066ff] cursor-pointer disabled:cursor-not-allowed';

export function CreateNegotiation({ customer, currentUser, onBack, onNavigateToLinks, mode = 'renegociacao' }: CreateNegotiationProps) {
  const isAntecipacao = mode === 'antecipacao';
  const isAdmin = currentUser.role === 'admin';
  // Limite de aprovação AUTOMÁTICA do desconto. Admin não passa por aprovação.
  const [autoApprovalLimit, setAutoApprovalLimit] = useState(isAdmin ? HARD_DISCOUNT_CAP : DEFAULT_AUTO_APPROVAL_LIMIT);
  // Teto do valor proposto sobre a dívida (%), configurável em Configurações.
  // Padrão alinhado ao backend (resolveMaxProposedPercent).
  const [maxProposedPercent, setMaxProposedPercent] = useState(DEFAULT_MAX_PROPOSED_PERCENT);

  const [paymentSimulations, setPaymentSimulations] = useState<PaymentSimulation[]>([]);
  const [simulationErrors, setSimulationErrors] = useState<Record<string, NegotiationFormErrors>>({});
  const [showAddPaymentMethodModal, setShowAddPaymentMethodModal] = useState(false);
  // Forma de pagamento que vai receber uma entrada (botão "+ Entrada" da tabela).
  const [entranceTargetId, setEntranceTargetId] = useState<string | null>(null);
  const [savedNegotiationId, setSavedNegotiationId] = useState<string | null>(null);
  // Destaque temporário no botão "Salvar Rascunho" quando o usuário tenta gerar
  // links sem ter salvo o rascunho antes (indicação da ação necessária).
  const [highlightSaveDraft, setHighlightSaveDraft] = useState(false);
  // Status de aprovação do desconto do rascunho salvo. PENDING bloqueia a geração
  // de links no backend (assertDiscountApproved) — refletimos isso na UI.
  const [discountApprovalStatus, setDiscountApprovalStatus] = useState<string | null>(null);
  // Nº de parcelas com que a negociação foi salva — decide se a aprovação pendente
  // é de parcelamento em 24x+ (mesmo fluxo do desconto) e o que a mensagem diz.
  const [savedPlannedInstallments, setSavedPlannedInstallments] = useState<number | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isGeneratingLinks, setIsGeneratingLinks] = useState(false);
  const [allPaymentMethods, setAllPaymentMethods] = useState<PaymentMethod[]>([]);
  const [titles, setTitles] = useState<FinancialTitle[]>([]);
  const [selectedInstallmentIds, setSelectedInstallmentIds] = useState<Set<string>>(new Set());
  const fxRates = useFxRates();
  // Campanha com condição especial de desconto (opcional) — quando selecionada,
  // seu maxDiscountPercent substitui o teto padrão na decisão de aprovação
  // automática, tanto aqui na UI (aviso abaixo) quanto no backend de fato.
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [selectedCampaignId, setSelectedCampaignId] = useState('');
  // Observação livre do registro (abatimento, combinado específico...). Ao salvar,
  // o servidor grava como a primeira anotação do histórico — que aparece logo
  // abaixo, em "Anotações", depois que o rascunho existe.
  const [observacao, setObservacao] = useState('');

  useEffect(() => {
    paymentMethodsService.list(true).then((data: PaymentMethod[]) => setAllPaymentMethods(data)).catch(() => {});
    financialTitlesService.listByCustomer(customer.id).then((data: FinancialTitle[]) => setTitles(data)).catch(() => {});
    campaignsService.list(true).then(setCampaigns).catch(() => {});
    // Só os tetos, não as configurações inteiras: o operador não tem acesso a
    // GET /settings (VULN-008). O servidor já devolve os valores resolvidos.
    settingsService.getDiscountLimit().then(({ maxDiscountPercent, maxProposedPercent }) => {
      if (!isAdmin && Number.isFinite(maxDiscountPercent) && maxDiscountPercent >= 0) setAutoApprovalLimit(maxDiscountPercent);
      if (typeof maxProposedPercent === 'number' && Number.isFinite(maxProposedPercent) && maxProposedPercent >= 100) {
        setMaxProposedPercent(maxProposedPercent);
      }
    }).catch(() => {});
  }, [customer.id]);

  // O teto da campanha vale para QUALQUER papel (o backend não faz exceção pra
  // ADMIN quando há campanha selecionada) — sobrescreve o valor calculado acima.
  useEffect(() => {
    if (!selectedCampaignId) return;
    const campaign = campaigns.find((c) => c.id === selectedCampaignId);
    if (campaign) setAutoApprovalLimit(campaign.maxDiscountPercent);
  }, [selectedCampaignId, campaigns]);

  // Só parcelas ainda em aberto podem ser negociadas — o backend rejeita qualquer
  // outro status (ver CreateNegotiationsUseCase).
  //
  // Cada parcela carrega a plataforma do título (Provi, TMB, Hotmart): essas
  // aparecem, para o operador ver por que não entram, mas não podem ser marcadas —
  // a cobrança é da plataforma, e o servidor recusa (CreateNegotiationsUseCase).
  const openInstallments = useMemo(
    () => titles.flatMap(t => (t.installments ?? []).map(i => ({ ...i, plataforma: platformOfPaymentMethod(t.paymentMethod) })))
      .filter(i => OPEN_INSTALLMENT_STATUSES.includes(i.status))
      // Antecipação: só o que ainda não venceu.
      .filter(i => !isAntecipacao || (i.status !== 'OVERDUE' && isDueTodayOrLater(i.dueDate))),
    [titles, isAntecipacao],
  );
  const negotiableInstallments = useMemo(() => openInstallments.filter(i => !i.plataforma), [openInstallments]);

  const selectedInstallments = useMemo(
    () => negotiableInstallments.filter(i => selectedInstallmentIds.has(i.id)),
    [negotiableInstallments, selectedInstallmentIds],
  );

  // Dívida negociada = soma das parcelas selecionadas, não o total em aberto do
  // cliente — a negociação passa a cobrir só o que foi marcado (ver
  // NegotiationInstallment no backend).
  const currentDebt = useMemo(
    () => selectedInstallments.reduce((sum, i) => sum + (i.amount ?? 0), 0),
    [selectedInstallments],
  );

  const toggleInstallment = (id: string) => {
    setSelectedInstallmentIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const toggleAllInstallments = () => {
    setSelectedInstallmentIds(prev =>
      prev.size === negotiableInstallments.length ? new Set() : new Set(negotiableInstallments.map(i => i.id)),
    );
  };

  // A mesma forma de pagamento pode entrar mais de uma vez: o aluno às vezes paga
  // em dois PIX separados, ou em dias diferentes. Cada linha é uma simulação
  // própria (chave sim.id) e vira um item de cobrança separado no envio, então
  // não há o que deduplicar — antes a forma já usada sumia da lista.
  const availablePaymentMethods = allPaymentMethods;

  const totalNegociado = useMemo(() => {
    return paymentSimulations.reduce((sum, sim) => sum + sim.totalValue, 0);
  }, [paymentSimulations]);

  const descontoAplicado = currentDebt - totalNegociado;
  const descontoPercentual = currentDebt > 0 ? (descontoAplicado / currentDebt) * 100 : 0;

  // Proposta ACIMA da dívida é legítima — é o caso de parcelamento com juros, e a
  // regra de negócio permite até o teto configurado (padrão 120%) do valor original
  // (ver validateProposedAmount).
  // Mas aí não existe desconto: existe acréscimo. Antes o front mandava o desconto
  // negativo e a requisição era recusada com o nome cru do campo em inglês
  // ("discountAmount não pode ser menor que 0"), deixando a proposta impossível de
  // salvar mesmo sendo permitida pela regra.
  //
  // Nada se perde ao enviar zero: o valor original e o proposto são ambos gravados,
  // então o acréscimo continua derivável de um pelo outro.
  const temAcrescimo = descontoAplicado < 0;
  const descontoParaSalvar = Math.max(0, Math.round(descontoAplicado * 100) / 100);
  const percentualParaSalvar = Math.max(0, Math.round(descontoPercentual * 100) / 100);

  // Conversão de moeda (só exibição + valor da cobrança PayPal) — ver createFx.
  const fx = useMemo(() => createFx(fxRates), [fxRates]);
  const { toDisplay, formatMoney } = fx;

  // O topo (Resumo da Dívida) só converte quando há UMA única moeda estrangeira
  // em uso nas formas de pagamento — com moedas misturadas não dá pra exibir um
  // valor único coerente, então mantém R$.
  const summaryCurrency: PaypalCurrency = useMemo(() => {
    const foreign = Array.from(new Set(paymentSimulations.map((s) => s.paypalCurrency).filter((c) => c !== 'BRL')));
    return foreign.length === 1 ? foreign[0] : 'BRL';
  }, [paymentSimulations]);

  const closeAddPaymentMethodModal = () => {
    setShowAddPaymentMethodModal(false);
    setEntranceTargetId(null);
  };

  const handleAddPaymentMethod = (paymentMethod: PaymentMethod) => {
    setPaymentSimulations(entranceTargetId
      ? addEntranceSimulation(paymentSimulations, entranceTargetId, paymentMethod)
      : [...paymentSimulations, createSimulation(paymentMethod)]);
    closeAddPaymentMethodModal();
  };

  const handleOpenEntrance = (id: string) => {
    setEntranceTargetId(id);
    setShowAddPaymentMethodModal(true);
  };

  const handleRemoveSimulation = (id: string) => {
    setPaymentSimulations(removeSimulation(paymentSimulations, id));
    setSimulationErrors(prev => { const next = { ...prev }; delete next[id]; return next; });
  };

  const FIELD_TO_ERROR_KEY: Partial<Record<keyof PaymentSimulation, keyof NegotiationFormErrors>> = {
    totalValue: 'proposedAmount',
    installments: 'installments',
    firstInstallmentDate: 'firstInstallmentDate',
  };

  const handleUpdateSimulation = (id: string, field: keyof PaymentSimulation, value: string | number | boolean) => {
    setPaymentSimulations(updateSimulations(paymentSimulations, id, field, value));
    const errorKey = FIELD_TO_ERROR_KEY[field];
    if (errorKey) {
      setSimulationErrors(prev => {
        if (!prev[id]?.[errorKey]) return prev;
        return { ...prev, [id]: { ...prev[id], [errorKey]: undefined } };
      });
    }
  };

  const totalPlannedInstallments = paymentSimulations.reduce((sum: number, sim: PaymentSimulation) => sum + sim.installments, 0);
  const pendingLongInstallments = requiresInstallmentsApproval(savedPlannedInstallments);
  const pendingApprovalMessage = pendingLongInstallments
    ? `Parcelamento em ${savedPlannedInstallments}x aguardando aprovação do líder de cobrança. Os links poderão ser gerados após a aprovação.`
    : 'Desconto acima do limite aguardando aprovação do líder de cobrança. Os links poderão ser gerados após a aprovação.';

  const handleSaveDraft = async () => {
    if (isSaving) return;
    setHighlightSaveDraft(false);
    if (selectedInstallmentIds.size === 0) { toast.error('Selecione pelo menos uma parcela em aberto para negociar.'); return; }
    if (paymentSimulations.length === 0) { toast.error('Adicione pelo menos uma forma de pagamento.'); return; }

    const newErrors: Record<string, NegotiationFormErrors> = {};
    for (const sim of paymentSimulations) {
      const errors = validateNegotiationSimulation({
        proposedAmount: sim.totalValue,
        installments: sim.installments,
        firstInstallmentDate: sim.firstInstallmentDate,
      });
      if (Object.keys(errors).length > 0) newErrors[sim.id] = errors;
    }
    if (Object.keys(newErrors).length > 0) { setSimulationErrors(newErrors); return; }
    setSimulationErrors({});
    setIsSaving(true);

    try {
      const created = await negotiationsService.create({
        customerId: customer.id,
        installmentIds: Array.from(selectedInstallmentIds),
        proposedAmount: totalNegociado,
        discountPercent: percentualParaSalvar,
        discountAmount: descontoParaSalvar,
        // Sem `status`: toda negociação nasce pendente no servidor (VULN-007).
        plannedInstallments: totalPlannedInstallments,
        campaignId: selectedCampaignId || undefined,
        notes: observacao.trim() || undefined,
      });

      auditService.create({
        action: 'Criar Rascunho de Negociação',
        module: 'negociações',
        entityId: created.id,
        details: `Rascunho criado para ${customer.name} - ${formatCurrency(totalNegociado)}`,
      });

      setSavedNegotiationId(created.id);
      setDiscountApprovalStatus(created.discountApprovalStatus ?? null);
      setSavedPlannedInstallments(created.plannedInstallments ?? null);
      toast.success('Rascunho salvo com sucesso!');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao salvar negociação. Tente novamente.';
      try { toast.error(JSON.parse(msg).message ?? msg); } catch { toast.error(msg); }
    } finally {
      setIsSaving(false);
    }
  };

  const handleGeneratePaymentLinks = async () => {
    if (!savedNegotiationId) {
      // Destaca o "Salvar Rascunho" em vez de só desabilitar o botão em silêncio.
      toast.error('Salve a negociação como rascunho primeiro.');
      setHighlightSaveDraft(true);
      setTimeout(() => setHighlightSaveDraft(false), 2500);
      return;
    }
    if (isGeneratingLinks) return;

    // Desconto pendente de aprovação bloqueia a geração no backend
    // (assertDiscountApproved) — avisa o motivo em vez de deixar falhar "no escuro".
    if (discountApprovalStatus === 'PENDING') {
      toast.error(pendingApprovalMessage);
      return;
    }

    const items = buildChargePlanItems(paymentSimulations, allPaymentMethods, fx);

    // Nenhuma forma de pagamento válida gerou item de cobrança — avisa em vez de
    // navegar para uma tela de cobranças vazia sem explicação.
    if (items.length === 0) {
      toast.error('Nenhuma forma de pagamento válida para gerar cobrança. Verifique as formas adicionadas.');
      return;
    }

    setIsGeneratingLinks(true);
    try {
      // O backend nunca lança um erro HTTP por item que falhou — captura
      // internamente e devolve 200 com o motivo em cada resultado (results[].error).
      // Sem ler isso aqui, a mensagem real do gateway se perdia: a tela só mostrava
      // um erro genérico (ou nada), e não tinha nenhum log de exceção pra procurar.
      const results: GenerateChargesResult =
        await billingService.generateNegotiationCharges(savedNegotiationId, items);
      const failed = results.filter((r) => r.plan?.status === 'FAILED');
      failed.forEach((r) => {
        toast.error(`Falha ao gerar cobrança (${r.plan.method}): ${r.error ?? 'motivo não informado pelo gateway'}`);
      });
      if (failed.length === 0) toast.success('Links de pagamento gerados com sucesso!');
      const aviso = deferredBoletosNotice(results);
      if (aviso) toast.info(aviso);
      // Navega para a tela de cobranças mesmo com falhas parciais (o usuário vê o
      // que foi gerado). Só não navega no erro "duro" tratado no catch abaixo.
      if (onNavigateToLinks) onNavigateToLinks(savedNegotiationId);
    } catch (err) {
      // Erro que aborta toda a geração (ex.: desconto pendente de aprovação).
      // Mostra a mensagem real (já traduzida pelo interceptor) e NÃO navega, pra
      // não jogar o usuário numa tela de cobranças vazia sem explicação.
      toast.error(err instanceof Error ? err.message : 'Erro ao gerar cobranças. Tente novamente.');
      // Gerar com 24x+ sem aprovação para esse parcelamento faz o servidor mandar a
      // negociação para aprovação (needsInstallmentsApproval) — reflete aqui para
      // o botão travar e o aviso aparecer, sem precisar recarregar a tela.
      if (needsInstallmentsApproval(discountApprovalStatus, savedPlannedInstallments, totalPlannedInstallments)) {
        setDiscountApprovalStatus('PENDING');
        setSavedPlannedInstallments(totalPlannedInstallments);
      }
    } finally {
      setIsGeneratingLinks(false);
    }
  };

  const handleApplyDiscountToSimulation = (id: string) => {
    setPaymentSimulations(paymentSimulations.map(sim => {
      if (sim.id !== id) return sim;
      if (sim.discountPercent < 0 || sim.discountPercent > HARD_DISCOUNT_CAP) {
        toast.error(`A porcentagem de desconto deve estar entre 0% e ${HARD_DISCOUNT_CAP}%.`);
        return sim;
      }
      const originalValue = sim.originalValue > 0 ? sim.originalValue : sim.totalValue;
      const newTotalValue = originalValue * (1 - sim.discountPercent / 100);
      return {
        ...sim,
        originalValue,
        totalValue: Math.round(newTotalValue * 100) / 100,
        installmentValue: sim.installments > 0 ? Math.round((newTotalValue / sim.installments) * 100) / 100 : 0,
      };
    }));
  };

  const handleCopyNegotiationSummary = () => {
    if (paymentSimulations.length === 0) { toast.error('Adicione pelo menos uma forma de pagamento primeiro.'); return; }

    const now = new Date();
    const hour = now.getHours();
    let greeting = 'bom dia';
    if (hour >= 12 && hour < 18) greeting = 'boa tarde';
    else if (hour >= 18) greeting = 'boa noite';

    const nl = String.fromCharCode(10);
    const validityDate = new Date();
    validityDate.setDate(validityDate.getDate() + 30);

    let summary = `Prezado ${customer.name}, ${greeting}! 👋${nl}${nl}`;
    summary += `💰 O valor em aberto atualizado hoje é ${formatCurrency(currentDebt)}.${nl}${nl}`;
    summary += `🎯 Condições oferecidas:${nl}${nl}`;

    paymentSimulations.forEach((sim, index) => {
      const parcela = formatMoney(toDisplay(sim.installmentValue, sim.paypalCurrency), sim.paypalCurrency);
      summary += `${index + 1} - 💳 ${sim.installments}x de ${parcela} via ${sim.paymentMethodName}${nl}${nl}`;
    });

    summary += `⏰ Condições válidas até ${formatDate(validityDate.toISOString())}.${nl}${nl}`;
    summary += `Att,${nl}${currentUser.name}`;

    // Ação só no navegador: o interceptor de auditoria da API não a vê.
    auditService.create({
      action: 'Copiar Resumo da Negociação',
      module: 'negociações',
      entityId: savedNegotiationId ?? undefined,
      details: `Copiou o resumo da proposta para ${customer.name} - ${formatCurrency(totalNegociado)}`,
    });

    navigator.clipboard.writeText(summary).then(() => {
      toast.success('Resumo copiado!');
    }).catch(() => {
      const textarea = document.createElement('textarea');
      textarea.value = summary;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      toast.success('Resumo copiado!');
    });
  };

  return (
    <div className="p-4 md:p-6 lg:p-8 bg-light-200 min-h-screen">
      <div className="mb-6">
        <div className="flex items-center gap-3 mb-4">
          <button onClick={onBack} className="p-2 text-text-secondary hover:bg-light-200 rounded-sm transition-colors">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-black text-heading-xl">{isAntecipacao ? 'Adiantar Parcelas' : 'Criar Negociação'}</h1>
            <p className="text-text-secondary text-title-md mt-1">Cliente: <span className="text-body-md-semi text-text-primary">{customer.name}</span></p>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-sm border-2 border-light-400 p-6 mb-6">
        <h2 className="text-text-primary mb-4">{isAntecipacao ? 'Parcelas a Adiantar' : 'Parcelas a Negociar'}</h2>
        {openInstallments.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-body-md">
              <thead className="bg-white border-b border-light-400">
                <tr>
                  <th className="px-4 py-3 text-left">
                    <input
                      type="checkbox"
                      checked={negotiableInstallments.length > 0 && selectedInstallmentIds.size === negotiableInstallments.length}
                      disabled={negotiableInstallments.length === 0}
                      onChange={toggleAllInstallments}
                      aria-label="Selecionar todas as parcelas"
                      className={CHECKBOX_PARCELA}
                    />
                  </th>
                  <th className="px-4 py-3 text-left text-text-secondary text-label-bold uppercase tracking-wider">Nº Parcela</th>
                  <th className="px-4 py-3 text-left text-text-secondary text-label-bold uppercase tracking-wider">Vencimento</th>
                  <th className="px-4 py-3 text-left text-text-secondary text-label-bold uppercase tracking-wider">Status</th>
                  <th className="px-4 py-3 text-left text-text-secondary text-label-bold uppercase tracking-wider">Valor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-400">
                {openInstallments.map((installment) => (
                  <tr key={installment.id} className={installment.plataforma ? 'opacity-60' : 'hover:bg-light-200'}>
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        checked={!installment.plataforma && selectedInstallmentIds.has(installment.id)}
                        disabled={!!installment.plataforma}
                        title={installment.plataforma ? `Cobrada pela ${installment.plataforma} — não é negociada pela TradeStars` : undefined}
                        onChange={() => toggleInstallment(installment.id)}
                        aria-label={`Selecionar parcela ${installment.sequenceNumber}`}
                        className={CHECKBOX_PARCELA}
                      />
                    </td>
                    <td className="px-4 py-3 text-text-primary">{installment.sequenceNumber}</td>
                    <td className="px-4 py-3 text-text-primary">{formatDateOnly(installment.dueDate)}</td>
                    <td className="px-4 py-3">
                      {installment.plataforma ? (
                        <Badge variant="purple">Cobrada pela {installment.plataforma}</Badge>
                      ) : (
                        // "A vencer": parcela futura do cronograma (sync de 05/10/2026). Pode
                        // entrar no acordo — ex.: quitação do contrato inteiro.
                        <Badge variant={installment.status === 'OVERDUE' ? 'danger' : isDueTodayOrLater(installment.dueDate) ? 'info' : 'warning'}>
                          {installment.status === 'OVERDUE' ? 'Vencida' : isDueTodayOrLater(installment.dueDate) ? 'A vencer' : 'Pendente'}
                        </Badge>
                      )}
                    </td>
                    <td className="px-4 py-3 text-text-primary">{formatCurrency(installment.amount ?? 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-text-secondary text-center py-8">
            {isAntecipacao ? 'Este aluno não tem parcelas a vencer para adiantar.' : 'Este cliente não tem parcelas em aberto para negociar.'}
          </p>
        )}
      </div>

      <div className="bg-white rounded-sm border-2 border-light-400 p-6 mb-6">
        <h2 className="text-text-primary mb-4">Resumo da Dívida Atual</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
          <div>
            <p className="text-text-secondary text-label uppercase tracking-wide mb-1">Valor Total da Dívida</p>
            <p className="text-status-red text-title-lg">{formatMoney(toDisplay(currentDebt, summaryCurrency), summaryCurrency)}</p>
          </div>
          {/* Desconto e acréscimo são coisas opostas e não podem usar o mesmo rótulo
              nem a mesma cor: antes, propor acima da dívida mostrava
              "Desconto Aplicado −R$ 655,56" em VERDE — número negativo na cor de
              quem ganhou algo. */}
          <div>
            <p className="text-text-secondary text-label uppercase tracking-wide mb-1">
              {temAcrescimo ? 'Acréscimo Aplicado' : 'Desconto Aplicado'}
            </p>
            <p className={`text-title-lg ${temAcrescimo ? 'text-status-orange' : 'text-status-green'}`}>
              {formatMoney(toDisplay(Math.abs(descontoAplicado), summaryCurrency), summaryCurrency)}
            </p>
            {Math.abs(descontoPercentual) > 0 && (
              <p className="text-text-secondary text-body-md">({Math.abs(descontoPercentual).toFixed(1)}%)</p>
            )}
          </div>
          <div>
            <p className="text-text-secondary text-label uppercase tracking-wide mb-1">Valor para Pagamento</p>
            <p className="text-brand text-title-lg">{formatMoney(toDisplay(totalNegociado, summaryCurrency), summaryCurrency)}</p>
          </div>
          <div>
            <p className="text-text-secondary text-label uppercase tracking-wide mb-1">Total de Parcelas</p>
            <p className="text-text-primary text-title-lg">{paymentSimulations.reduce((sum, sim) => sum + sim.installments, 0)}</p>
          </div>
        </div>

        {/* O teto (padrão 120%, em Configurações) é regra do sistema (validateProposedAmount), e antes o
            operador só descobria que passou dele ao tentar salvar. Avisar aqui, com
            o valor máximo em reais, evita a proposta refeita do zero. */}
        {temAcrescimo && (
          <p className="text-body-md text-status-orange mt-4">
            O valor proposto está acima da dívida — permitido, mas no máximo{' '}
            <strong>{formatMoney(toDisplay(Math.round(currentDebt * maxProposedPercent) / 100, summaryCurrency), summaryCurrency)}</strong> ({maxProposedPercent}% da dívida).
          </p>
        )}
      </div>

      {campaigns.length > 0 && (
        <div className="bg-white rounded-sm border-2 border-light-400 p-6 mb-6">
          <h2 className="text-text-primary mb-4">Campanha (opcional)</h2>
          <div className="max-w-sm">
            <FloatingLabelSelect
              label="Campanha com condição especial"
              value={selectedCampaignId}
              onChange={(e) => setSelectedCampaignId(e.target.value)}
            >
              <option value="">Nenhuma — usar teto padrão do sistema</option>
              {campaigns.map((c) => (
                <option key={c.id} value={c.id}>{c.name} (até {c.maxDiscountPercent}% sem aprovação)</option>
              ))}
            </FloatingLabelSelect>
          </div>
        </div>
      )}

      <div className="bg-white rounded-sm border-2 border-light-400 p-6 mb-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-text-primary">Formas de Pagamento</h2>
          <Button variant="primary" icon={Plus} onClick={() => setShowAddPaymentMethodModal(true)} disabled={availablePaymentMethods.length === 0}>
            Adicionar Forma de Pagamento
          </Button>
        </div>

        {paymentSimulations.length > 0 ? (
          <PaymentSimulationsTable
            simulations={paymentSimulations}
            allPaymentMethods={allPaymentMethods}
            errors={simulationErrors}
            fx={fx}
            onUpdate={handleUpdateSimulation}
            onRemove={handleRemoveSimulation}
            discount={{ autoApprovalLimit, onApply: handleApplyDiscountToSimulation }}
            entrance={{ onAdd: handleOpenEntrance }}
          />
        ) : (
          <div className="text-center py-12 text-text-secondary">
            <p>Nenhuma forma de pagamento adicionada ainda.</p>
            <p className="text-body-md mt-2">Clique em &quot;Adicionar Forma de Pagamento&quot; para começar.</p>
          </div>
        )}
      </div>

      {/* Depois de salvo, a observação já está em "Anotações" (abaixo) — o campo
          some para não parecer que ainda dá para editar o que foi registrado. */}
      {!savedNegotiationId && (
        <div className="bg-white rounded-sm border-2 border-light-400 p-6 mb-6">
          <h2 className="text-text-primary mb-1">Observação (opcional)</h2>
          <p className="text-body-md text-text-secondary mb-4">
            Registre aqui casos específicos, como abatimentos ou combinados com o aluno. Fica no histórico de anotações da negociação, com seu nome e a data.
          </p>
          <FloatingLabelTextarea
            label="Observação"
            value={observacao}
            onChange={(e) => setObservacao(e.target.value)}
            maxLength={OBSERVACAO_MAX}
            rows={3}
          />
        </div>
      )}

      <div className="bg-white rounded-sm border-2 border-light-400 p-6">
        <div className="flex justify-between items-center">
          <Button variant="outline" icon={Copy} onClick={handleCopyNegotiationSummary} disabled={paymentSimulations.length === 0}>
            Copiar Resumo
          </Button>
          <div className="flex gap-3">
            <Button variant="outline" icon={X} onClick={onBack}>Cancelar</Button>
            <Button
              variant="outline"
              icon={Save}
              onClick={handleSaveDraft}
              disabled={isSaving || savedNegotiationId !== null || paymentSimulations.length === 0 || selectedInstallmentIds.size === 0}
              className={highlightSaveDraft ? 'ring-2 ring-[#0066ff] ring-offset-2 animate-pulse' : ''}
            >
              {isSaving ? 'Salvando...' : savedNegotiationId ? 'Rascunho Salvo ✓' : 'Salvar como Rascunho'}
            </Button>
            {/* Desabilitado só quando NÃO HÁ NADA a fazer: sem parcela marcada, sem
                forma de pagamento, ou com o desconto travado esperando aprovação.
                Continua habilitado quando o único item que falta é salvar o
                rascunho — é o clique nesse estado que dispara o aviso e destaca o
                "Salvar como Rascunho", e desabilitar o botão apagaria essa
                orientação. Antes ele ficava habilitado em todos os casos, inclusive
                com a tela vazia. */}
            <Button
              variant="primary"
              icon={LinkIcon}
              onClick={handleGeneratePaymentLinks}
              disabled={
                isGeneratingLinks ||
                selectedInstallmentIds.size === 0 ||
                paymentSimulations.length === 0 ||
                discountApprovalStatus === 'PENDING'
              }
              title={
                discountApprovalStatus === 'PENDING'
                  ? pendingApprovalMessage
                  : selectedInstallmentIds.size === 0
                    ? 'Marque as parcelas que entram na negociação'
                    : paymentSimulations.length === 0
                      ? 'Adicione ao menos uma forma de pagamento'
                      : undefined
              }
            >
              {isGeneratingLinks ? 'Gerando cobranças...' : 'Gerar Links de Pagamento'}
            </Button>
          </div>
        </div>
        {/* A dica tem de apontar o PRÓXIMO passo possível, e só ele.
            Antes era uma frase fixa — "Salve o rascunho para habilitar a geração
            dos links" — exibida sempre que houvesse forma de pagamento. Mas sem
            parcela marcada o botão de salvar rascunho TAMBÉM está desabilitado, e a
            tela mandava o operador fazer justamente o que ele não podia: dois botões
            apagados e uma instrução impossível, sem dizer o que faltava.
            A dica no botão desabilitado não resolvia: navegador não dispara hover
            em botão desabilitado, então o `title` nunca aparecia. */}
        {savedNegotiationId ? (
          <p className="text-status-green text-body-md text-right mt-2">✓ Negociação salva! ID: {savedNegotiationId}</p>
        ) : (
          <p className="text-text-secondary text-body-md text-right mt-2">
            {openInstallments.length === 0
              ? isAntecipacao
                ? 'Este aluno não tem parcela a vencer, então não há o que adiantar.'
                : 'Este aluno não tem parcela em aberto, então não há o que negociar. Cadastre a dívida no perfil dele, em "Nova Dívida".'
              : negotiableInstallments.length === 0
                ? 'As parcelas em aberto deste aluno são cobradas pela plataforma (Provi, TMB ou Hotmart) — não há dívida da TradeStars para negociar.'
              : selectedInstallmentIds.size === 0
                ? `Marque em "${isAntecipacao ? 'Parcelas a Adiantar' : 'Parcelas a Negociar'}" quais parcelas entram neste acordo.`
                : paymentSimulations.length === 0
                  ? 'Adicione ao menos uma forma de pagamento para continuar.'
                  : 'Salve o rascunho para habilitar a geração dos links de pagamento.'}
          </p>
        )}
        {savedNegotiationId && discountApprovalStatus === 'PENDING' && (
          <div className="mt-3 rounded-sm bg-status-warning/10 border border-status-warning px-4 py-3 text-body-md text-black">
            ⏳ {pendingLongInstallments ? `Parcelamento em ${savedPlannedInstallments}x` : 'Desconto acima do limite'}{' '}
            <strong>aguardando aprovação do líder de cobrança</strong>. A geração dos links de pagamento fica bloqueada até a aprovação.
          </div>
        )}
      </div>

      {savedNegotiationId && (
        <NegotiationNotes
          negotiationId={savedNegotiationId}
          currentUserId={currentUser.id}
          isAdmin={isAdmin}
        />
      )}

      <AddPaymentMethodModal
        isOpen={showAddPaymentMethodModal}
        availablePaymentMethods={availablePaymentMethods}
        onClose={closeAddPaymentMethodModal}
        onAdd={handleAddPaymentMethod}
        title={entranceTargetId ? 'Adicionar Entrada' : undefined}
        hint={entranceTargetId ? ENTRANCE_MODAL_HINT : undefined}
      />
    </div>
  );
}
