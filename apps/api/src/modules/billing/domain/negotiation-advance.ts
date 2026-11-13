import { ChargeStatus } from '@prisma/client';

/**
 * Adiantamento de parcelas e baixa por parcela no saldo devedor da negociação.
 *
 * Até 13/11/2026 a confirmação de QUALQUER cobrança de um Payment parcelado
 * (boleto Asaas em N vezes, forma manual em N vezes, Cielo recorrente, assinatura
 * PayPal) abatia o Payment inteiro na negociação: a 1ª parcela paga zerava o saldo
 * devedor, concluía a negociação e lançava comissão sobre o total. As outras N-1
 * não abatiam nada. Agora cada cobrança abate só a própria fatia
 * (chargeRecoveryBrl), e é sobre esse saldo que o adiantamento trabalha.
 *
 * Adiantamento: o operador escolhe quantas parcelas adiantar; o sistema pega as
 * N ÚLTIMAS cobranças pendentes (amortização "de trás para frente": o prazo
 * encurta, as próximas parcelas continuam iguais). O cliente paga o valor de face
 * delas com ADVANCE_DISCOUNT_PERCENT de desconto, numa cobrança nova. Quando ela é
 * confirmada, o saldo devedor cai o valor de face inteiro (o desconto amortiza
 * junto), o valor recuperado sobe só o que entrou de fato, e as cobranças
 * adiantadas são canceladas. Antes da confirmação nada muda: se o cliente não
 * pagar, as parcelas continuam valendo.
 */

export const ADVANCE_DISCOUNT_PERCENT = 5;

const round2 = (n: number) => Math.round(n * 100) / 100;
const num = (v: unknown) => Number(v ?? 0);

const OPEN_CHARGE_STATUSES: ChargeStatus[] = ['PENDING', 'PROCESSING'];

export interface AdvanceMetadata {
  chargeIds: string[];
  faceValueBrl: number;
  discountBrl: number;
  discountPercent: number;
}

/** Gravado na cobrança do adiantamento quando ela é confirmada (estorno lê daqui). */
export interface AdvanceSettlement {
  cancelledChargeIds: string[];
  amortizedBrl: number;
}

interface ChargeLike {
  id: string;
  status: ChargeStatus | string;
  amount: unknown;
  metadata?: unknown;
}

interface PaymentLike {
  totalAmount: unknown;
  currency?: string | null;
  totalAmountBrl?: unknown;
}

export function chargeMetadata(charge: { metadata?: unknown }): Record<string, unknown> {
  const m = charge.metadata;
  return m && typeof m === 'object' && !Array.isArray(m) ? (m as Record<string, unknown>) : {};
}

export function advanceMetadataOf(charge: { metadata?: unknown }): AdvanceMetadata | null {
  const advance = chargeMetadata(charge).advance as AdvanceMetadata | undefined;
  return advance && Array.isArray(advance.chargeIds) ? advance : null;
}

export function advanceSettlementOf(charge: { metadata?: unknown }): AdvanceSettlement | null {
  const settlement = chargeMetadata(charge).advanceSettlement as AdvanceSettlement | undefined;
  return settlement && typeof settlement.amortizedBrl === 'number' ? settlement : null;
}

/** Cobrança cancelada porque um adiantamento pago a cobriu. */
export function isAdvancedCharge(charge: ChargeLike): boolean {
  return charge.status === 'CANCELLED' && typeof chargeMetadata(charge).advancedBy === 'string';
}

/** Quanto a cobrança abateu da negociação ao ser confirmada (gravado na confirmação). */
export function recoveredBrlOf(charge: { metadata?: unknown }): number | null {
  const v = chargeMetadata(charge).recoveredBrl;
  return typeof v === 'number' ? v : null;
}

/**
 * Valor do Payment em REAIS. O valor recuperado (amountRecovered) é em R$ e
 * alimenta comissão, dashboard, relatórios e o BigQuery; em pagamento estrangeiro
 * (PayPal em USD/EUR/GBP) totalAmount está na moeda do link — somá-lo direto
 * contava US$ 200 como R$ 200 e a negociação nunca concluía. Sem o equivalente
 * gravado (pagamentos anteriores a ele), usa totalAmount como antes.
 */
export function paymentTotalBrl(payment: PaymentLike): number {
  const foreign = payment.currency && payment.currency !== 'BRL';
  return round2(num(foreign && payment.totalAmountBrl != null ? payment.totalAmountBrl : payment.totalAmount));
}

/** Fatia da cobrança em R$: proporcional ao valor dela dentro do Payment. */
export function chargeShareBrl(charge: ChargeLike, payment: PaymentLike): number {
  const total = num(payment.totalAmount);
  if (total <= 0) return round2(num(charge.amount));
  return round2((num(charge.amount) / total) * paymentTotalBrl(payment));
}

/**
 * Quanto a confirmação desta cobrança abate do saldo da negociação.
 *
 * - Payment de uma cobrança só: o valor do Payment, como sempre foi.
 * - Parcelado: a fatia da cobrança. A última a fechar (todas as outras pagas ou
 *   cobertas por adiantamento) leva o que sobrou, para os centavos do
 *   arredondamento (1000 / 3 = 333,33) não deixarem saldo eterno de R$ 0,01.
 */
export function chargeRecoveryBrl(charge: ChargeLike, payment: PaymentLike, paymentCharges: ChargeLike[]): number {
  const others = paymentCharges.filter((c) => c.id !== charge.id);
  if (others.length === 0) return paymentTotalBrl(payment);
  // Parcelado confirmado antes da baixa por parcela: a 1ª cobrança paga já abateu
  // o Payment inteiro (e não gravou recoveredBrl). Abater de novo contaria duas vezes.
  // Toda confirmação nova grava recoveredBrl; confirmada sem ele é desse tempo.
  if (others.some((c) => c.status === 'CONFIRMED' && recoveredBrlOf(c) === null)) return 0;
  const allOthersSettled = others.every((c) => c.status === 'CONFIRMED' || isAdvancedCharge(c));
  if (!allOthersSettled) return chargeShareBrl(charge, payment);
  const othersBrl = others.reduce((sum, c) => sum + (recoveredBrlOf(c) ?? chargeShareBrl(c, payment)), 0);
  return Math.max(0, round2(paymentTotalBrl(payment) - othersBrl));
}

export interface AdvanceCandidate {
  id: string;
  status: string;
  gateway: string;
  dueDate: Date;
  createdAt?: Date;
  metadata?: unknown;
  isDownPayment: boolean;
  shareBrl: number;
}

/**
 * Pode entrar num adiantamento: pendente, ainda a vencer e cancelável parcela a
 * parcela.
 *
 * Fica de fora: a entrada (ela é que libera os boletos futuros); assinatura
 * PayPal (só cancela a assinatura inteira, não um ciclo); cartão parcelado numa
 * cobrança só (as parcelas são da operadora, não nossas); cobrança vencida (pagar
 * atrasado não é antecipar); e outro adiantamento.
 */
export function isAdvanceable(candidate: AdvanceCandidate, today: Date): boolean {
  if (candidate.status !== 'PENDING') return false;
  if (candidate.isDownPayment) return false;
  if (candidate.gateway === 'PAYPAL') return false;
  if (advanceMetadataOf(candidate)) return false;
  if (num(chargeMetadata(candidate).installments) > 1) return false;
  const startOfToday = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  return candidate.dueDate >= startOfToday;
}

/** As N últimas (vencimento mais distante primeiro). */
export function selectLastCharges<T extends AdvanceCandidate>(candidates: T[], n: number): T[] {
  return [...candidates]
    .sort((a, b) => {
      const byDue = b.dueDate.getTime() - a.dueDate.getTime();
      if (byDue !== 0) return byDue;
      return (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0) || b.id.localeCompare(a.id);
    })
    .slice(0, n);
}

export interface AdvanceQuote {
  faceValueBrl: number;
  discountPercent: number;
  discountBrl: number;
  amountBrl: number;
}

export function quoteAdvance(charges: Array<{ shareBrl: number }>, discountPercent = ADVANCE_DISCOUNT_PERCENT): AdvanceQuote {
  const faceValueBrl = round2(charges.reduce((sum, c) => sum + c.shareBrl, 0));
  const discountBrl = round2((faceValueBrl * discountPercent) / 100);
  return { faceValueBrl, discountPercent, discountBrl, amountBrl: round2(faceValueBrl - discountBrl) };
}

/**
 * Quanto o adiantamento pago amortiza do saldo devedor.
 *
 * Todas as parcelas cobertas ainda pendentes: o valor de face delas
 * (cancelledFaceBrl), inteiro. Se o cliente pagou alguma por fora no meio do
 * caminho, ela já abateu sozinha; o adiantamento amortiza o valor de face das
 * restantes mais o que entrou além do preço delas com desconto. Na prática:
 * o que entrou + o desconto proporcional ao que foi coberto.
 *
 * cancelledFaceBrl vem calculado na confirmação (com o ajuste de centavos da
 * última parcela de cada Payment), por isso pode diferir 1 centavo da cotação.
 */
export function advanceAmortizationBrl(
  advance: AdvanceMetadata,
  cashBrl: number,
  cancelledFaceBrl: number,
): number {
  if (advance.faceValueBrl <= 0) return round2(cashBrl);
  const coveredRatio = Math.min(1, cancelledFaceBrl / advance.faceValueBrl);
  const coveredPrice = (advance.faceValueBrl - advance.discountBrl) * coveredRatio;
  return Math.max(0, round2(cancelledFaceBrl + cashBrl - coveredPrice));
}

export function isOpenCharge(status: string): boolean {
  return OPEN_CHARGE_STATUSES.includes(status as ChargeStatus);
}
