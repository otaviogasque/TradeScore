'use client';

import { useState, useMemo, useEffect } from 'react';
import { User, Customer, PaymentMethod } from '@/types';
import { auditService } from '@/features/audit/services/audit.service';
import { toast } from 'sonner';
import { paymentMethodsService } from '@/features/payments/services/payment-methods.service';
import { billingService } from '@/features/payments/services/billing.service';
import { ChargeMethod, NegotiationChargePlanItem, PaypalCurrency } from '@/features/payments/types/charge.types';
import { negotiationsService } from '@/features/negotiations/services/negotiations.service';
import { financialTitlesService } from '@/features/customers/services/financial-titles.service';
import { FinancialTitle, Installment } from '@/features/customers/types/customer.types';
import { validateNegotiationSimulation, NegotiationFormErrors } from '@/features/negotiations/schemas/negotiation-schema';
import { formatCurrency, formatDate } from '@/lib/utils/formatters';
import { ArrowLeft, Plus, Trash2, X, Save, Link as LinkIcon, Calculator, Copy } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge, BadgeVariant } from '@/components/ui/Badge';
import { DatePicker } from '@/components/ui/DatePicker';
import { AddPaymentMethodModal } from './AddPaymentMethodModal';
import { NegotiationNotes } from './NegotiationNotes';
import { settingsService } from '@/features/settings/services/settings.service';
import { campaignsService } from '@/features/campaigns/services/campaigns.service';
import { Campaign } from '@/features/campaigns/types/campaign.types';
import { FloatingLabelSelect } from '@/components/ui/FloatingLabelInput';

interface CreateNegotiationProps {
  customer: Customer;
  currentUser: User;
  onBack: () => void;
  onNavigateToLinks?: (negotiationId: string) => void;
}

interface PaymentSimulation {
  id: string;
  paymentMethodId: string;
  paymentMethodName: string;
  isInstant: boolean;
  minEntrance: number;
  totalValue: number;
  installments: number;
  installmentValue: number;
  firstInstallmentDate: string;
  maxInstallments: number;
  discountPercent: number;
  originalValue: number;
  /** Só faz diferença para cartão via Cielo — ver GATEWAY_CAPABLE_METHODS/rowGateway. */
  cieloRecurring: boolean;
  /**
   * Só faz diferença quando cieloRecurring=true. false = recorrente automático
   * (cartão tokenizado, cobrado sozinho). true = recorrente manual — mesmo
   * cronograma mensal, mas cada ciclo é confirmado via comprovante, igual à forma
   * "Manual" (ver ConfirmManualChargeUseCase).
   */
  cieloManual: boolean;
  /** Só faz diferença para cartão via PayPal — ver rowGateway. */
  paypalCurrency: PaypalCurrency;
}

const PAYPAL_CURRENCY_OPTIONS: { value: PaypalCurrency; label: string }[] = [
  { value: 'BRL', label: 'BRL — Real' },
  { value: 'USD', label: 'USD — Dólar' },
  { value: 'EUR', label: 'EUR — Euro' },
  { value: 'GBP', label: 'GBP — Libra Esterlina' },
];

// Cor própria por gateway no badge da coluna Gateway — o gateway em si vem do
// catálogo (PaymentMethod.gateway), escolhido ao cadastrar a forma de pagamento em
// "Formas de Pagamento", não é mais escolhido aqui na negociação.
// Mesma tag de status, só com cores da paleta do design system.
const GATEWAY_VARIANTS: Record<'ASAAS' | 'CIELO' | 'PAYPAL', BadgeVariant> = {
  ASAAS: 'info',
  CIELO: 'warning',
  PAYPAL: 'purple',
};

const GATEWAY_LABELS: Record<'ASAAS' | 'CIELO' | 'PAYPAL', string> = {
  ASAAS: 'Asaas',
  CIELO: 'Cielo',
  PAYPAL: 'PayPal',
};

// Mapeia o método real (PaymentMethod.method, catálogo administrável) para o
// ChargeMethod do billing — todo método do catálogo tem equivalente hoje (mesmo os
// sem gateway automático, que viram Charge manual — ver GATEWAY_CAPABLE_METHODS).
const CATALOG_METHOD_TO_CHARGE_METHOD: Record<string, ChargeMethod | undefined> = {
  pix: 'PIX',
  boleto: 'BOLETO',
  cartao_credito: 'CREDIT_CARD',
  transferencia_bancaria: 'BANK_TRANSFER',
  outro: 'OTHER',
};

// Métodos com um gateway automático de verdade (Asaas/Cielo/PayPal) — os demais
// (transferência bancária, outro) nunca têm cobrança automática, mesmo que a forma
// de pagamento esteja marcada como "automatico" no catálogo por engano.
const GATEWAY_CAPABLE_METHODS: ChargeMethod[] = ['PIX', 'BOLETO', 'CREDIT_CARD'];

// Teto ABSOLUTO que o operador consegue digitar no campo de desconto (limite de
// sanidade). Não confundir com o limite de APROVAÇÃO AUTOMÁTICA (autoApprovalLimit):
// até esse limite o desconto é aprovado na hora; acima dele a negociação exige
// aprovação da Líder do Setor de Cobrança (o backend marca discountApprovalStatus =
// PENDING e notifica os gestores — ver CreateNegotiationsUseCase).
const HARD_DISCOUNT_CAP = 100;
// Limite padrão de aprovação automática (%), alinhado ao default do backend
// (resolveMaxDiscountPercent). Sobrescrito pela config global max_discount_percent.
const DEFAULT_AUTO_APPROVAL_LIMIT = 15;

const CurrencyFormattedInput = ({
  value,
  onChange,
  className = '',
  placeholder = '0,00'
}: {
  value: number;
  onChange: (value: number) => void;
  className?: string;
  placeholder?: string;
}) => {
  const [displayValue, setDisplayValue] = useState('');

  const formatToBrazilian = (num: number): string => {
    if (num === 0) return '';
    return num.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  const formatAsUserTypes = (input: string): string => {
    const numbersOnly = input.replace(/\D/g, '');
    if (!numbersOnly) return '';
    const numValue = parseInt(numbersOnly, 10) / 100;
    return numValue.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  const parseToNumber = (formatted: string): number => {
    if (!formatted) return 0;
    const normalized = formatted.replace(/\./g, '').replace(',', '.');
    const parsed = parseFloat(normalized);
    return isNaN(parsed) ? 0 : parsed;
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const numbersOnly = e.target.value.replace(/\D/g, '');
    const formatted = formatAsUserTypes(numbersOnly);
    setDisplayValue(formatted);
    onChange(parseToNumber(formatted));
  };

  const currentDisplay = displayValue || (value > 0 ? formatToBrazilian(value) : '');

  return (
    <input
      type="text"
      inputMode="numeric"
      value={currentDisplay}
      onChange={handleChange}
      className={className}
      placeholder={placeholder}
    />
  );
};

const OPEN_INSTALLMENT_STATUSES: Installment['status'][] = ['PENDING', 'OVERDUE'];

export function CreateNegotiation({ customer, currentUser, onBack, onNavigateToLinks }: CreateNegotiationProps) {
  const isAdmin = currentUser.role === 'admin';
  // Limite de aprovação AUTOMÁTICA do desconto. Admin não passa por aprovação.
  const [autoApprovalLimit, setAutoApprovalLimit] = useState(isAdmin ? HARD_DISCOUNT_CAP : DEFAULT_AUTO_APPROVAL_LIMIT);

  const [paymentSimulations, setPaymentSimulations] = useState<PaymentSimulation[]>([]);
  const [simulationErrors, setSimulationErrors] = useState<Record<string, NegotiationFormErrors>>({});
  const [showAddPaymentMethodModal, setShowAddPaymentMethodModal] = useState(false);
  const [savedNegotiationId, setSavedNegotiationId] = useState<string | null>(null);
  // Destaque temporário no botão "Salvar Rascunho" quando o usuário tenta gerar
  // links sem ter salvo o rascunho antes (indicação da ação necessária).
  const [highlightSaveDraft, setHighlightSaveDraft] = useState(false);
  // Status de aprovação do desconto do rascunho salvo. PENDING bloqueia a geração
  // de links no backend (assertDiscountApproved) — refletimos isso na UI.
  const [discountApprovalStatus, setDiscountApprovalStatus] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isGeneratingLinks, setIsGeneratingLinks] = useState(false);
  const [allPaymentMethods, setAllPaymentMethods] = useState<PaymentMethod[]>([]);
  const [titles, setTitles] = useState<FinancialTitle[]>([]);
  const [selectedInstallmentIds, setSelectedInstallmentIds] = useState<Set<string>>(new Set());
  // Cotação ao vivo, base BRL: fxRates[cur] = quantas unidades de `cur` valem
  // 1 BRL (BRL=1). null = ainda não carregou / indisponível. Usado só pra
  // EXIBIR e pro valor enviado à cobrança PayPal — o valor gravado da
  // negociação continua SEMPRE em R$ (ver toDisplay/toBRL abaixo).
  const [fxRates, setFxRates] = useState<Partial<Record<PaypalCurrency, number>> | null>(null);
  // Campanha com condição especial de desconto (opcional) — quando selecionada,
  // seu maxDiscountPercent substitui o teto padrão na decisão de aprovação
  // automática, tanto aqui na UI (aviso abaixo) quanto no backend de fato.
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [selectedCampaignId, setSelectedCampaignId] = useState('');

  useEffect(() => {
    paymentMethodsService.list(true).then((data: PaymentMethod[]) => setAllPaymentMethods(data)).catch(() => {});
    financialTitlesService.listByCustomer(customer.id).then((data: FinancialTitle[]) => setTitles(data)).catch(() => {});
    campaignsService.list(true).then(setCampaigns).catch(() => {});
    if (!isAdmin) {
      settingsService.getAll().then((settings: Record<string, string>) => {
        const configured = parseFloat(settings['max_discount_percent']);
        if (!isNaN(configured) && configured >= 0) setAutoApprovalLimit(configured);
      }).catch(() => {});
    }
  }, [customer.id]);

  // O teto da campanha vale para QUALQUER papel (o backend não faz exceção pra
  // ADMIN quando há campanha selecionada) — sobrescreve o valor calculado acima.
  useEffect(() => {
    if (!selectedCampaignId) return;
    const campaign = campaigns.find((c) => c.id === selectedCampaignId);
    if (campaign) setAutoApprovalLimit(campaign.maxDiscountPercent);
  }, [selectedCampaignId, campaigns]);

  // API pública gratuita, sem chave. Falha silenciosa: sem cotação, a troca de
  // moeda estrangeira é bloqueada (ver o onChange do seletor) e tudo segue em R$.
  useEffect(() => {
    let cancelled = false;
    fetch('https://open.er-api.com/v6/latest/BRL')
      .then((r) => r.json())
      .then((d) => {
        if (cancelled || d?.result !== 'success' || !d.rates) return;
        setFxRates({ BRL: 1, USD: d.rates.USD, EUR: d.rates.EUR, GBP: d.rates.GBP });
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  // Só parcelas ainda em aberto podem ser negociadas — o backend rejeita qualquer
  // outro status (ver CreateNegotiationsUseCase).
  const openInstallments = useMemo(
    () => titles.flatMap(t => t.installments ?? []).filter(i => OPEN_INSTALLMENT_STATUSES.includes(i.status)),
    [titles],
  );

  const selectedInstallments = useMemo(
    () => openInstallments.filter(i => selectedInstallmentIds.has(i.id)),
    [openInstallments, selectedInstallmentIds],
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
      prev.size === openInstallments.length ? new Set() : new Set(openInstallments.map(i => i.id)),
    );
  };

  const availablePaymentMethods = useMemo(() => {
    const selectedIds = paymentSimulations.map(ps => ps.paymentMethodId);
    return allPaymentMethods.filter((pm: PaymentMethod) => !selectedIds.includes(pm.id));
  }, [allPaymentMethods, paymentSimulations]);

  const totalNegociado = useMemo(() => {
    return paymentSimulations.reduce((sum, sim) => sum + sim.totalValue, 0);
  }, [paymentSimulations]);

  const descontoAplicado = currentDebt - totalNegociado;
  const descontoPercentual = currentDebt > 0 ? (descontoAplicado / currentDebt) * 100 : 0;

  // Proposta ACIMA da dívida é legítima — é o caso de parcelamento com juros, e a
  // regra de negócio permite até 110% do valor original (ver validateProposedAmount).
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

  // ── Conversão de moeda (só exibição + valor da cobrança PayPal) ──────────────
  // O valor "âncora" guardado em cada sim (minEntrance/totalValue/...) é SEMPRE
  // em R$. toDisplay converte R$→moeda pra mostrar; toBRL converte de volta
  // quando o operador edita com uma moeda estrangeira selecionada. Sem cotação
  // (fxRates null) ou em BRL, ambas são identidade — nada muda.
  const round2 = (n: number) => Math.round(n * 100) / 100;
  const toDisplay = (brl: number, cur: PaypalCurrency) =>
    cur === 'BRL' || !fxRates?.[cur] ? brl : round2(brl * (fxRates[cur] as number));
  const toBRL = (shown: number, cur: PaypalCurrency) =>
    cur === 'BRL' || !fxRates?.[cur] ? shown : round2(shown / (fxRates[cur] as number));
  const formatMoney = (v: number, cur: PaypalCurrency = 'BRL') =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: cur }).format(v ?? 0);

  // O topo (Resumo da Dívida) só converte quando há UMA única moeda estrangeira
  // em uso nas formas de pagamento — com moedas misturadas não dá pra exibir um
  // valor único coerente, então mantém R$.
  const summaryCurrency: PaypalCurrency = useMemo(() => {
    const foreign = Array.from(new Set(paymentSimulations.map((s) => s.paypalCurrency).filter((c) => c !== 'BRL')));
    return foreign.length === 1 ? foreign[0] : 'BRL';
  }, [paymentSimulations]);

  const handleAddPaymentMethod = (paymentMethod: PaymentMethod) => {
    const newSimulation: PaymentSimulation = {
      id: `sim-${Date.now()}`,
      paymentMethodId: paymentMethod.id,
      paymentMethodName: paymentMethod.name,
      isInstant: paymentMethod.isInstantPayment,
      minEntrance: 0,
      totalValue: 0,
      installments: 1,
      installmentValue: 0,
      firstInstallmentDate: '',
      maxInstallments: paymentMethod.maxInstallments,
      discountPercent: 0,
      originalValue: 0,
      cieloRecurring: false,
      cieloManual: false,
      paypalCurrency: 'BRL',
    };
    setPaymentSimulations([...paymentSimulations, newSimulation]);
    setShowAddPaymentMethodModal(false);
  };

  const handleRemoveSimulation = (id: string) => {
    setPaymentSimulations(paymentSimulations.filter(sim => sim.id !== id));
    setSimulationErrors(prev => { const next = { ...prev }; delete next[id]; return next; });
  };

  const FIELD_TO_ERROR_KEY: Partial<Record<keyof PaymentSimulation, keyof NegotiationFormErrors>> = {
    totalValue: 'proposedAmount',
    installments: 'installments',
    firstInstallmentDate: 'firstInstallmentDate',
  };

  const handleUpdateSimulation = (id: string, field: keyof PaymentSimulation, value: string | number | boolean) => {
    setPaymentSimulations(paymentSimulations.map(sim => {
      if (sim.id !== id) return sim;
      const updated = { ...sim, [field]: value };
      // Desmarcar "Recorrente" some com o checkbox "Manual" — sem isso ficaria um
      // cieloManual=true "fantasma" guardado, sem UI pra desmarcar, se o operador
      // desmarcar recorrência depois de já ter marcado manual.
      if (field === 'cieloRecurring' && value === false) {
        updated.cieloManual = false;
      }
      if (field === 'totalValue' || field === 'installments') {
        const total = field === 'totalValue' ? (value as number) : sim.totalValue;
        const installments = field === 'installments' ? (value as number) : sim.installments;
        updated.installmentValue = installments > 0 ? total / installments : 0;
      }
      return updated;
    }));
    const errorKey = FIELD_TO_ERROR_KEY[field];
    if (errorKey) {
      setSimulationErrors(prev => {
        if (!prev[id]?.[errorKey]) return prev;
        return { ...prev, [id]: { ...prev[id], [errorKey]: undefined } };
      });
    }
  };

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
        status: 'pendente',
        plannedInstallments: paymentSimulations.reduce((sum: number, sim: PaymentSimulation) => sum + sim.installments, 0),
        campaignId: selectedCampaignId || undefined,
      });

      auditService.create({
        action: 'Criar Rascunho de Negociação',
        module: 'negociações',
        entityId: created.id,
        details: `Rascunho criado para ${customer.name} - ${formatCurrency(totalNegociado)}`,
      });

      setSavedNegotiationId(created.id);
      setDiscountApprovalStatus(created.discountApprovalStatus ?? null);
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
      toast.error('Desconto acima do limite aguardando aprovação do líder de cobrança. Os links poderão ser gerados após a aprovação.');
      return;
    }

    const items = paymentSimulations
      .map((sim): NegotiationChargePlanItem | null => {
        const catalogPaymentMethod = allPaymentMethods.find((pm) => pm.id === sim.paymentMethodId);
        const method = catalogPaymentMethod ? CATALOG_METHOD_TO_CHARGE_METHOD[catalogPaymentMethod.method] : undefined;
        if (!method) return null;
        // Formas marcadas como "manual" no catálogo (ou métodos sem gateway
        // automático, como transferência bancária/outro) não chamam nenhum gateway —
        // ainda assim viram uma Charge de verdade (gateway=MANUAL), que só é
        // confirmada depois via comprovante validado (ver PaymentLinks.tsx).
        const isManual = catalogPaymentMethod?.type !== 'automatico' || !GATEWAY_CAPABLE_METHODS.includes(method);
        // Só cartão PayPal automático cobra em moeda estrangeira. O valor e a
        // moeda enviados andam JUNTOS: ou é (valor convertido + moeda), ou é
        // (valor em R$ + sem moeda) — nunca valor convertido cobrado como BRL.
        const isPaypalCard = !isManual && method === 'CREDIT_CARD' && catalogPaymentMethod!.gateway === 'PAYPAL';
        return {
          method,
          totalValue: isPaypalCard ? toDisplay(sim.totalValue, sim.paypalCurrency) : sim.totalValue,
          installments: sim.installments,
          firstDueDate: sim.firstInstallmentDate,
          gateway: isManual
            ? 'MANUAL'
            // Só faz diferença para method=CREDIT_CARD — vem do catálogo (a forma de
            // pagamento escolhida já define o gateway), ignorado pelo backend para
            // os demais métodos.
            : method === 'CREDIT_CARD' ? (catalogPaymentMethod!.gateway ?? 'ASAAS') : undefined,
          // Só faz diferença para method=CREDIT_CARD + gateway=CIELO automático — ver
          // checkbox "Recorrente" na coluna Gateway (generatePendingCieloCharge vs.
          // generateCieloRecurringCharge no backend).
          recurring: !isManual && method === 'CREDIT_CARD' && catalogPaymentMethod!.gateway === 'CIELO' ? sim.cieloRecurring : undefined,
          // Só faz diferença quando recurring=true acima — ver checkbox "Manual
          // (comprovante)", só visível com "Recorrente" marcado.
          manual:
            !isManual && method === 'CREDIT_CARD' && catalogPaymentMethod!.gateway === 'CIELO' && sim.cieloRecurring
              ? sim.cieloManual
              : undefined,
          // Ausente/BRL preserva o comportamento atual.
          currency: isPaypalCard ? sim.paypalCurrency : undefined,
        };
      })
      .filter((item): item is NegotiationChargePlanItem => item !== null);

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
      const results: Array<{ plan: { method: string; status: string }; error?: string }> =
        await billingService.generateNegotiationCharges(savedNegotiationId, items);
      const failed = results.filter((r) => r.plan?.status === 'FAILED');
      failed.forEach((r) => {
        toast.error(`Falha ao gerar cobrança (${r.plan.method}): ${r.error ?? 'motivo não informado pelo gateway'}`);
      });
      if (failed.length === 0) toast.success('Links de pagamento gerados com sucesso!');
      // Navega para a tela de cobranças mesmo com falhas parciais (o usuário vê o
      // que foi gerado). Só não navega no erro "duro" tratado no catch abaixo.
      if (onNavigateToLinks) onNavigateToLinks(savedNegotiationId);
    } catch (err) {
      // Erro que aborta toda a geração (ex.: desconto pendente de aprovação).
      // Mostra a mensagem real (já traduzida pelo interceptor) e NÃO navega, pra
      // não jogar o usuário numa tela de cobranças vazia sem explicação.
      toast.error(err instanceof Error ? err.message : 'Erro ao gerar cobranças. Tente novamente.');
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
    <div className="p-8 bg-light-200 min-h-screen">
      <div className="mb-6">
        <div className="flex items-center gap-3 mb-4">
          <button onClick={onBack} className="p-2 text-text-secondary hover:bg-light-200 rounded-sm transition-colors">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-black text-heading-xl">Criar Negociação</h1>
            <p className="text-text-secondary text-title-md mt-1">Cliente: <span className="text-body-md-semi text-text-primary">{customer.name}</span></p>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-sm border-2 border-light-400 p-6 mb-6">
        <h2 className="text-text-primary mb-4">Parcelas a Negociar</h2>
        {openInstallments.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-body-md">
              <thead className="bg-white border-b border-light-400">
                <tr>
                  <th className="px-4 py-3 text-left">
                    <input
                      type="checkbox"
                      checked={selectedInstallmentIds.size === openInstallments.length}
                      onChange={toggleAllInstallments}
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
                  <tr key={installment.id} className="hover:bg-light-200">
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        checked={selectedInstallmentIds.has(installment.id)}
                        onChange={() => toggleInstallment(installment.id)}
                      />
                    </td>
                    <td className="px-4 py-3 text-text-primary">{installment.sequenceNumber}</td>
                    <td className="px-4 py-3 text-text-primary">{formatDate(installment.dueDate)}</td>
                    <td className="px-4 py-3">
                      <Badge variant={installment.status === 'OVERDUE' ? 'danger' : 'warning'}>
                        {installment.status === 'OVERDUE' ? 'Vencida' : 'Pendente'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-text-primary">{formatCurrency(installment.amount ?? 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-text-secondary text-center py-8">Este cliente não tem parcelas em aberto para negociar.</p>
        )}
      </div>

      <div className="bg-white rounded-sm border-2 border-light-400 p-6 mb-6">
        <h2 className="text-text-primary mb-4">Resumo da Dívida Atual</h2>
        <div className="grid grid-cols-4 gap-6">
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

        {/* O teto de 110% é regra do sistema (validateProposedAmount), e antes o
            operador só descobria que passou dele ao tentar salvar. Avisar aqui, com
            o valor máximo em reais, evita a proposta refeita do zero. */}
        {temAcrescimo && (
          <p className="text-body-md text-status-orange mt-4">
            O valor proposto está acima da dívida — permitido, mas no máximo{' '}
            <strong>{formatMoney(toDisplay(currentDebt * 1.1, summaryCurrency), summaryCurrency)}</strong> (110% da dívida).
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
          <div className="overflow-x-auto">
            <table className="w-full text-body-md">
              <thead className="bg-white border-b border-light-400">
                <tr>
                  <th className="px-4 py-3 text-left text-text-secondary text-label-bold uppercase tracking-wider">Forma de Pagamento</th>
                  <th className="px-4 py-3 text-left text-text-secondary text-label-bold uppercase tracking-wider">Gateway</th>
                  <th className="px-4 py-3 text-left text-text-secondary text-label-bold uppercase tracking-wider">À vista</th>
                  <th className="px-4 py-3 text-left text-text-secondary text-label-bold uppercase tracking-wider">Mín. Entrada (R$)</th>
                  <th className="px-4 py-3 text-left text-text-secondary text-label-bold uppercase tracking-wider">Valor Total (R$)</th>
                  <th className="px-4 py-3 text-left text-text-secondary text-label-bold uppercase tracking-wider">Parcelas</th>
                  <th className="px-4 py-3 text-left text-text-secondary text-label-bold uppercase tracking-wider">Valor Parcela (R$)</th>
                  <th className="px-4 py-3 text-left text-text-secondary text-label-bold uppercase tracking-wider">Primeira Parcela</th>
                  <th className="px-4 py-3 text-left text-text-secondary text-label-bold uppercase tracking-wider">Desconto (%)</th>
                  <th className="px-4 py-3 text-left text-text-secondary text-label-bold uppercase tracking-wider"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-400">
                {paymentSimulations.map((sim) => {
                  const catalogPaymentMethod = allPaymentMethods.find((pm) => pm.id === sim.paymentMethodId);
                  const chargeMethod = catalogPaymentMethod ? CATALOG_METHOD_TO_CHARGE_METHOD[catalogPaymentMethod.method] : undefined;
                  const isGatewayCapableRow = chargeMethod ? GATEWAY_CAPABLE_METHODS.includes(chargeMethod) : false;
                  const rowGateway = chargeMethod === 'CREDIT_CARD' ? (catalogPaymentMethod?.gateway ?? 'ASAAS') : 'ASAAS';
                  // Formas "automatico" no catálogo com método com gateway configurado
                  // (PIX/boleto/cartão) geram cobrança real ao clicar em "Gerar Links de
                  // Pagamento" (ver handleGeneratePaymentLinks). Qualquer outra combinação
                  // ("manual", ou método sem gateway automático como transferência
                  // bancária/outro) ainda gera uma Charge — só que manual, confirmada depois
                  // via comprovante (ver "Gestão de Cobranças" da negociação).
                  const isAutomatic = catalogPaymentMethod?.type === 'automatico' && isGatewayCapableRow;
                  return (
                  <tr key={sim.id} className="hover:bg-light-200">
                    <td className="px-4 py-3 text-text-primary">{sim.paymentMethodName}</td>
                    <td className="px-4 py-3">
                      {isAutomatic ? (
                        <div className="flex flex-col gap-1">
                          {/* Gateway é uma propriedade da forma de pagamento escolhida (catálogo,
                              configurado em "Formas de Pagamento") — aqui é só leitura. */}
                          <Badge variant={GATEWAY_VARIANTS[rowGateway]} className="w-fit">
                            {GATEWAY_LABELS[rowGateway]}
                          </Badge>
                          {rowGateway === 'CIELO' && (
                            <>
                              <label
                                className="flex items-center gap-1 text-caption text-text-secondary cursor-pointer"
                                title='Parcelado (padrão): uma única transação, a Cielo/bandeira divide em N vezes. Recorrente: N cobranças reais, uma por ciclo mensal, cobradas automaticamente pelo cartão tokenizado no 1º ciclo.'
                              >
                                <input
                                  type="checkbox"
                                  checked={sim.cieloRecurring}
                                  onChange={(e) => handleUpdateSimulation(sim.id, 'cieloRecurring', e.target.checked)}
                                />
                                Recorrente
                              </label>
                              {sim.cieloRecurring && (
                                <label
                                  className="flex items-center gap-1 text-caption text-text-secondary cursor-pointer pl-4"
                                  title='Recorrente automático (padrão): cartão tokenizado no 1º ciclo, cobrado sozinho todo mês pelo scheduler. Recorrente manual: mesmo cronograma mensal, mas sem link/tokenização — o cartão é cobrado pelo operador fora do sistema (ex.: maquininha própria) e cada ciclo é confirmado aqui via comprovante validado.'
                                >
                                  <input
                                    type="checkbox"
                                    checked={sim.cieloManual}
                                    onChange={(e) => handleUpdateSimulation(sim.id, 'cieloManual', e.target.checked)}
                                  />
                                  Manual (comprovante)
                                </label>
                              )}
                            </>
                          )}
                          {rowGateway === 'PAYPAL' && (
                            <select
                              value={sim.paypalCurrency}
                              onChange={(e) => {
                                const cur = e.target.value as PaypalCurrency;
                                // Sem cotação carregada não dá pra converter — mantém R$ e avisa.
                                if (cur !== 'BRL' && !fxRates) {
                                  toast.error('Cotação de câmbio indisponível no momento. Tente novamente em instantes.');
                                  return;
                                }
                                handleUpdateSimulation(sim.id, 'paypalCurrency', cur);
                              }}
                              className="text-caption border border-light-400 rounded-sm px-1 py-0.5 focus:outline-none focus:border-[#0066ff]"
                              title="Moeda da cobrança no PayPal. Os valores são convertidos automaticamente pela cotação do dia; o valor gravado da negociação permanece em R$."
                            >
                              {PAYPAL_CURRENCY_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>{opt.label}</option>
                              ))}
                            </select>
                          )}
                        </div>
                      ) : (
                        <span
                          className="text-status-orange text-caption"
                          title='Esta forma de pagamento não gera cobrança automática (marcada como "Manual" no catálogo, ou método sem gateway configurado) — ao clicar em "Gerar Links de Pagamento" ela cria uma cobrança manual, que precisa de comprovante enviado e validado antes de poder ser confirmada.'
                        >
                          Manual — confirmação via comprovante
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={sim.isInstant ? 'success' : 'default'}>
                        {sim.isInstant ? 'SIM' : 'NÃO'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      {/* key inclui a moeda: ao trocar, o input remonta e re-exibe
                          o valor convertido (o componente guarda estado interno). */}
                      <CurrencyFormattedInput
                        key={`${sim.id}-minEntrance-${sim.paypalCurrency}`}
                        value={toDisplay(sim.minEntrance, sim.paypalCurrency)}
                        onChange={(value) => handleUpdateSimulation(sim.id, 'minEntrance', toBRL(value, sim.paypalCurrency))}
                        className="w-24 px-2 py-1 border border-light-400 rounded-sm focus:outline-none focus:border-[#0066ff]"
                      />
                    </td>
                    <td className="px-4 py-3">
                      <CurrencyFormattedInput
                        key={`${sim.id}-totalValue-${sim.paypalCurrency}`}
                        value={toDisplay(sim.totalValue, sim.paypalCurrency)}
                        onChange={(value) => handleUpdateSimulation(sim.id, 'totalValue', toBRL(value, sim.paypalCurrency))}
                        className={`w-28 px-2 py-1 border rounded-sm focus:outline-none focus:border-[#0066ff] ${simulationErrors[sim.id]?.proposedAmount ? 'border-status-red' : 'border-light-400'}`}
                      />
                      {simulationErrors[sim.id]?.proposedAmount && (
                        <p className="text-caption text-status-red mt-1 w-28">{simulationErrors[sim.id].proposedAmount}</p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={sim.installments}
                        onChange={(e) => handleUpdateSimulation(sim.id, 'installments', parseInt(e.target.value))}
                        className={`w-16 px-2 py-1 border rounded-sm focus:outline-none focus:border-[#0066ff] ${simulationErrors[sim.id]?.installments ? 'border-status-red' : 'border-light-400'}`}
                      >
                        {Array.from({ length: sim.maxInstallments }, (_, i) => i + 1).map(num => (
                          <option key={num} value={num}>{num}x</option>
                        ))}
                      </select>
                      {simulationErrors[sim.id]?.installments && (
                        <p className="text-caption text-status-red mt-1">{simulationErrors[sim.id].installments}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-text-primary">{formatMoney(toDisplay(sim.installmentValue, sim.paypalCurrency), sim.paypalCurrency)}</td>
                    <td className="px-4 py-3">
                      <DatePicker
                        value={sim.firstInstallmentDate}
                        onChange={(date) => handleUpdateSimulation(sim.id, 'firstInstallmentDate', date)}
                        className={simulationErrors[sim.id]?.firstInstallmentDate ? 'border-status-red' : ''}
                      />
                      {simulationErrors[sim.id]?.firstInstallmentDate && (
                        <p className="text-caption text-status-red mt-1">{simulationErrors[sim.id].firstInstallmentDate}</p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex gap-1 items-center">
                        <input
                          type="number"
                          min={0}
                          max={HARD_DISCOUNT_CAP}
                          step={1}
                          value={sim.discountPercent || ''}
                          onChange={(e) => handleUpdateSimulation(sim.id, 'discountPercent', Math.min(parseFloat(e.target.value) || 0, HARD_DISCOUNT_CAP))}
                          className="w-16 px-2 py-1 border border-light-400 rounded-sm focus:outline-none focus:border-[#0066ff]"
                          placeholder="0"
                        />
                        <button onClick={() => handleApplyDiscountToSimulation(sim.id)} className="p-1 text-brand hover:bg-brand/10 rounded-sm transition-colors">
                          <Calculator className="w-4 h-4" />
                        </button>
                      </div>
                      {sim.discountPercent > autoApprovalLimit && (
                        <p className="text-caption text-status-orange mt-1 w-40">
                          Acima de {autoApprovalLimit}% — exige aprovação da Líder do Setor de Cobrança
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <button onClick={() => handleRemoveSimulation(sim.id)} className="text-black hover:opacity-70 transition-colors">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="text-center py-12 text-text-secondary">
            <p>Nenhuma forma de pagamento adicionada ainda.</p>
            <p className="text-body-md mt-2">Clique em &quot;Adicionar Forma de Pagamento&quot; para começar.</p>
          </div>
        )}
      </div>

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
                  ? 'Aguardando a aprovação do desconto pelo líder de cobrança'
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
              ? 'Este aluno não tem parcela em aberto, então não há o que negociar. Cadastre a dívida no perfil dele, em "Nova Dívida".'
              : selectedInstallmentIds.size === 0
                ? 'Marque em "Parcelas a Negociar" quais parcelas entram neste acordo.'
                : paymentSimulations.length === 0
                  ? 'Adicione ao menos uma forma de pagamento para continuar.'
                  : 'Salve o rascunho para habilitar a geração dos links de pagamento.'}
          </p>
        )}
        {savedNegotiationId && discountApprovalStatus === 'PENDING' && (
          <div className="mt-3 rounded-sm bg-status-warning/10 border border-status-warning px-4 py-3 text-body-md text-black">
            ⏳ Desconto acima do limite <strong>aguardando aprovação do líder de cobrança</strong>. A geração dos links de pagamento fica bloqueada até a aprovação.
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
        onClose={() => setShowAddPaymentMethodModal(false)}
        onAdd={handleAddPaymentMethod}
      />
    </div>
  );
}
