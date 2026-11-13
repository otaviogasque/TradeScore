import { PaymentMethod } from '@/types';
import { BadgeVariant } from '@/components/ui/Badge';
import { ChargeMethod, NegotiationChargePlanItem, PaypalCurrency } from '@/features/payments/types/charge.types';

/**
 * Formas de pagamento de uma negociação, do jeito que a tela as edita, e a
 * tradução delas para o pedido de cobrança.
 *
 * Moram aqui, e não dentro de CreateNegotiation, porque desde 01/10/2026 há dois
 * lugares que geram cobrança: a tela de criar negociação e a de cobranças da
 * negociação (para quem salvou o rascunho e saiu, ou esperou a aprovação do
 * desconto). As duas têm de montar o MESMO pedido — gateway, recorrência, moeda —
 * e uma cópia da regra é como as duas acabam divergindo.
 */

export interface PaymentSimulation {
  id: string;
  paymentMethodId: string;
  paymentMethodName: string;
  isInstant: boolean;
  totalValue: number;
  installments: number;
  installmentValue: number;
  /**
   * Linha criada pelo botão "+ Entrada" de outra forma de pagamento (id dela).
   * O valor digitado aqui sai do total da forma de origem (ver CreateNegotiation).
   */
  entranceFor?: string;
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
  /**
   * Moeda da cobrança: cartão PayPal automático ou forma manual internacional
   * (ver acceptsForeignCurrency). O nome ficou do tempo em que só o PayPal tinha.
   */
  paypalCurrency: PaypalCurrency;
}

export const PAYPAL_CURRENCY_OPTIONS: { value: PaypalCurrency; label: string }[] = [
  { value: 'BRL', label: 'BRL — Real' },
  { value: 'USD', label: 'USD — Dólar' },
  { value: 'EUR', label: 'EUR — Euro' },
  { value: 'GBP', label: 'GBP — Libra Esterlina' },
];

// Formas manuais internacionais (Bic Angola, transferência/remessa, PayPal
// manual): mesmas moedas do PayPal + kwanza. O PayPal não aceita AOA.
export const MANUAL_CURRENCY_OPTIONS: { value: PaypalCurrency; label: string }[] = [
  ...PAYPAL_CURRENCY_OPTIONS,
  { value: 'AOA', label: 'AOA — Kwanza' },
];

/**
 * Forma de pagamento manual que pode ser cobrada em outra moeda: método
 * "transferência bancária" ou "outro" (onde ficam Bic Angola, Remessa Online,
 * PayPal manual). PIX/boleto/cartão manuais são sempre em reais.
 */
export function acceptsForeignCurrency(method: ChargeMethod | undefined, isManual: boolean): boolean {
  return isManual && (method === 'BANK_TRANSFER' || method === 'OTHER');
}

// Cor própria por gateway no badge da coluna Gateway — o gateway em si vem do
// catálogo (PaymentMethod.gateway), escolhido ao cadastrar a forma de pagamento em
// "Formas de Pagamento", não é mais escolhido aqui na negociação.
// Mesma tag de status, só com cores da paleta do design system.
export const GATEWAY_VARIANTS: Record<'ASAAS' | 'CIELO' | 'PAYPAL', BadgeVariant> = {
  ASAAS: 'info',
  CIELO: 'warning',
  PAYPAL: 'purple',
};

export const GATEWAY_LABELS: Record<'ASAAS' | 'CIELO' | 'PAYPAL', string> = {
  ASAAS: 'Asaas',
  CIELO: 'Cielo',
  PAYPAL: 'PayPal',
};

// Mapeia o método real (PaymentMethod.method, catálogo administrável) para o
// ChargeMethod do billing — todo método do catálogo tem equivalente hoje (mesmo os
// sem gateway automático, que viram Charge manual — ver GATEWAY_CAPABLE_METHODS).
export const CATALOG_METHOD_TO_CHARGE_METHOD: Record<string, ChargeMethod | undefined> = {
  pix: 'PIX',
  boleto: 'BOLETO',
  cartao_credito: 'CREDIT_CARD',
  transferencia_bancaria: 'BANK_TRANSFER',
  outro: 'OTHER',
};

// Métodos com um gateway automático de verdade (Asaas/Cielo/PayPal) — os demais
// (transferência bancária, outro) nunca têm cobrança automática, mesmo que a forma
// de pagamento esteja marcada como "automatico" no catálogo por engano.
export const GATEWAY_CAPABLE_METHODS: ChargeMethod[] = ['PIX', 'BOLETO', 'CREDIT_CARD'];

/** Taxas base BRL: rates[cur] = quantas unidades de `cur` valem 1 BRL. */
export type FxRates = Partial<Record<PaypalCurrency, number>> | null;

const round2 = (n: number) => Math.round(n * 100) / 100;

// ── Conversão de moeda (só exibição + valor da cobrança PayPal) ──────────────
// O valor "âncora" guardado em cada sim (totalValue/installmentValue/...) é SEMPRE
// em R$. toDisplay converte R$→moeda pra mostrar; toBRL converte de volta
// quando o operador edita com uma moeda estrangeira selecionada. Sem cotação
// (fxRates null) ou em BRL, ambas são identidade — nada muda.
export function createFx(fxRates: FxRates) {
  return {
    available: fxRates !== null,
    toDisplay: (brl: number, cur: PaypalCurrency) =>
      cur === 'BRL' || !fxRates?.[cur] ? brl : round2(brl * (fxRates[cur] as number)),
    toBRL: (shown: number, cur: PaypalCurrency) =>
      cur === 'BRL' || !fxRates?.[cur] ? shown : round2(shown / (fxRates[cur] as number)),
    formatMoney: (v: number, cur: PaypalCurrency = 'BRL') =>
      new Intl.NumberFormat('pt-BR', { style: 'currency', currency: cur }).format(v ?? 0),
  };
}

export type Fx = ReturnType<typeof createFx>;

export function createSimulation(paymentMethod: PaymentMethod): PaymentSimulation {
  return {
    id: `sim-${Date.now()}`,
    paymentMethodId: paymentMethod.id,
    paymentMethodName: paymentMethod.name,
    isInstant: paymentMethod.isInstantPayment,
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
}

export function applySimulationField(
  sim: PaymentSimulation,
  field: keyof PaymentSimulation,
  value: string | number | boolean,
): PaymentSimulation {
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
}

// ── Entrada (botão "+ Entrada" da tabela) ──────────────────────────────────
// A entrada é uma forma de pagamento própria (1x), ligada à forma parcelada por
// `entranceFor`. O valor dela sai do total da parcelada, para a parcela sair
// (total - entrada) ÷ parcelas. Usado na criação e na geração tardia.

/** Insere a entrada (1x) logo acima da forma parcelada. */
export function addEntranceSimulation(
  sims: PaymentSimulation[],
  targetId: string,
  paymentMethod: PaymentMethod,
): PaymentSimulation[] {
  const entrada: PaymentSimulation = { ...createSimulation(paymentMethod), installments: 1, entranceFor: targetId };
  const idx = sims.findIndex((sim) => sim.id === targetId);
  const next = [...sims];
  next.splice(idx < 0 ? next.length : idx, 0, entrada);
  return next;
}

/** applySimulationField + mudança no valor da entrada desconta/devolve na parcelada. */
export function updateSimulations(
  sims: PaymentSimulation[],
  id: string,
  field: keyof PaymentSimulation,
  value: string | number | boolean,
): PaymentSimulation[] {
  const atual = sims.find((sim) => sim.id === id);
  const delta = atual?.entranceFor && field === 'totalValue' ? (value as number) - atual.totalValue : 0;
  return sims.map((sim) => {
    if (sim.id === id) return applySimulationField(sim, field, value);
    if (delta && sim.id === atual?.entranceFor) {
      return applySimulationField(sim, 'totalValue', Math.max(0, round2(sim.totalValue - delta)));
    }
    return sim;
  });
}

/** Remove a forma; se era entrada, o valor volta para a parcelada. */
export function removeSimulation(sims: PaymentSimulation[], id: string): PaymentSimulation[] {
  const removida = sims.find((sim) => sim.id === id);
  return sims
    .filter((sim) => sim.id !== id)
    .map((sim) => {
      if (removida?.entranceFor && sim.id === removida.entranceFor) {
        return applySimulationField(sim, 'totalValue', round2(sim.totalValue + removida.totalValue));
      }
      // Removeu a parcelada: a entrada fica, só perde o vínculo.
      if (sim.entranceFor === id) return { ...sim, entranceFor: undefined };
      return sim;
    });
}

export const ENTRANCE_MODAL_HINT =
  'Escolha como a entrada será paga (ex.: PIX). Ela entra como 1x, e o valor digitado sai do total parcelado.';

/**
 * Traduz as formas de pagamento no pedido de cobrança. Forma sem método
 * reconhecido no catálogo some do pedido — quem chama decide o que fazer com uma
 * lista vazia.
 */
export function buildChargePlanItems(
  simulations: PaymentSimulation[],
  allPaymentMethods: PaymentMethod[],
  fx: Fx,
): NegotiationChargePlanItem[] {
  return simulations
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
      // Cartão PayPal ou forma manual internacional (Bic Angola etc.): a cobrança
      // sai na moeda escolhida; o valor em R$ vai junto em totalValueBrl.
      const hasCurrency = isPaypalCard || acceptsForeignCurrency(method, isManual);
      return {
        method,
        // Entrada é cobrada na hora; boleto que não é entrada espera a entrada paga
        // e o termo OK (ver renegotiation-flow.ts no backend).
        ...(sim.entranceFor ? { isDownPayment: true } : {}),
        totalValue: hasCurrency ? fx.toDisplay(sim.totalValue, sim.paypalCurrency) : sim.totalValue,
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
        currency: hasCurrency ? sim.paypalCurrency : undefined,
        // Valor em R$ do item estrangeiro (o link sai em `currency`, com
        // totalValue convertido): é o que abate da negociação no pagamento.
        totalValueBrl: hasCurrency && sim.paypalCurrency && sim.paypalCurrency !== 'BRL'
          ? Math.round(sim.totalValue * 100) / 100
          : undefined,
      };
    })
    .filter((item): item is NegotiationChargePlanItem => item !== null);
}

/**
 * Resposta de POST /billing/negotiations/:id/charge-plans. O backend nunca lança
 * erro HTTP por item que falhou — captura e devolve 200 com o motivo em
 * `results[].error`, então quem chama TEM de ler isso para mostrar o motivo.
 */
export type GenerateChargesResult = Array<{ plan: { method: string; status: string }; error?: string; deferred?: boolean }>;

/**
 * Aviso para os boletos futuros que ficaram guardados (AWAITING_RELEASE): eles
 * não saem agora, e sim quando a entrada for paga e o termo de renegociação
 * estiver OK. null quando nada ficou guardado.
 */
export function deferredBoletosNotice(results: GenerateChargesResult): string | null {
  const guardados = results.filter((r) => r.deferred).length;
  if (guardados === 0) return null;
  return guardados === 1
    ? '1 boleto futuro aguardando a entrada paga e o termo de renegociação OK. Ele será gerado automaticamente.'
    : `${guardados} boletos futuros aguardando a entrada paga e o termo de renegociação OK. Eles serão gerados automaticamente.`;
}
