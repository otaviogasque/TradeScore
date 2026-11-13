import { LateFeeConfig, NO_LATE_FEE_CONFIG } from './late-fee-config';
import { CollectionPlatform, platformOfPaymentMethod } from '../../financial-titles/domain/collection-platform';

/**
 * - ativo: tem parcela VENCIDA em aberto (inadimplente).
 * - em_dia: tem dívida aberta, mas nada vencido — só parcelas a vencer.
 * - em_negociacao: tem título em negociação (vence os demais).
 * - quitado: tem títulos, nenhum em aberto.
 * - inativo: sem título nenhum (fora os de plataforma).
 */
export type CustomerDerivedStatus = 'ativo' | 'em_dia' | 'em_negociacao' | 'quitado' | 'inativo';

export interface CustomerSummary {
  openAmount: number;
  status: CustomerDerivedStatus;
  titlesCount: number;
  oldestOverdueDueDate: Date | null;
  // Produtos em que o cliente está em débito — ver productOfTitle.
  productDescriptions: string[];
  // Unidades das dívidas (Tribo, Aldeia, Outro — FinancialTitle.unit, vinda da
  // `unidade` do BigQuery).
  units: string[];
  // Cada produto com a unidade da dívida dele — o filtro "Produto" e a lista
  // mostram "0523 Mem (Tribo)". Par por título, sem repetir.
  products: Array<{ name: string; unit: string | null }>;
  // Dívida cobrada por plataforma (Provi, TMB, Hotmart — ver collection-platform.ts).
  // NÃO entra em openAmount, oldestOverdueDueDate nem status: não é carteira da
  // cobrança. Fica separada para a tela poder mostrar "R$ X na Provi".
  platforms: CollectionPlatform[];
  platformOpenAmount: number;
  // Tem dívida e toda ela é de plataforma: some da lista por padrão.
  onlyPlatformDebt: boolean;
}

interface InstallmentLike {
  status: string;
  amount: any;
  dueDate: Date;
}

interface FinancialTitleLike {
  status: string;
  isWrittenOff: boolean;
  description?: string | null;
  costCenter?: string | null;
  unit?: string | null;
  paymentMethod?: string | null;
  installments?: InstallmentLike[];
}

/**
 * O produto de uma dívida: o que foi digitado no cadastro manual (`description`)
 * ou, nos títulos que vêm do BigQuery, o centro de custo (`costCenter`).
 *
 * Até 05/10/2026 só `description` contava — e ela está vazia em todos os títulos
 * sincronizados, de propósito: na origem, `descricao` é o NOME DO ALUNO em 90%
 * das linhas (81.969 de 90.720), e o sync parou de gravá-la (ver
 * RunFinancialSyncUseCase). O produto de verdade sempre esteve em `centro_custo`
 * ("0523 Mem", "0522 Member Tribe", "Aldeia 0225ALD"), preenchido em 97% dos
 * títulos — só não era lido. Resultado: filtro de Produto sem nada e o aluno
 * sem dizer de qual produto é a dívida.
 */
export function productOfTitle(title: { description?: string | null; costCenter?: string | null }): string | null {
  return title.description?.trim() || title.costCenter?.trim() || null;
}

const OPEN_INSTALLMENT_STATUSES = new Set(['PENDING', 'OVERDUE']);
const ACTIVE_TITLE_STATUSES = new Set(['OPEN', 'PARTIALLY_PAID']);
const MS_PER_DAY = 1000 * 60 * 60 * 24;

/**
 * Juros pro-rata por dia corrido de atraso, escalonado por faixas de dias
 * (ex.: 1%/mês até 30 dias, 2%/mês de 31 a 60, 3%/mês daí em diante) — cada
 * faixa cobra sua própria taxa só sobre os dias que caem dentro dela, sem
 * compor entre faixas.
 */
function calculateTieredInterest(amount: number, daysOverdue: number, tiers: LateFeeConfig['interestTiers']): number {
  let daysConsumed = 0;
  let total = 0;
  for (const tier of tiers ?? []) {
    const upperBound = tier.maxDays ?? Infinity;
    const daysInTier = Math.min(upperBound, daysOverdue) - daysConsumed;
    if (daysInTier <= 0) continue;
    total += amount * (tier.monthlyRate / 100 / 30) * daysInTier;
    daysConsumed += daysInTier;
    if (daysConsumed >= daysOverdue) break;
  }
  return total;
}

/**
 * Multa fixa (uma vez, ao entrar em atraso) + juros simples ao mês, pro-rata
 * por dia corrido de atraso — não é composto. Parcelas PENDING (ainda não
 * vencidas) nunca recebem acréscimo.
 */
function calculateLateFee(amount: number, dueDate: Date, today: Date, config: LateFeeConfig): number {
  const daysOverdue = Math.floor((today.getTime() - dueDate.getTime()) / MS_PER_DAY);
  if (daysOverdue <= 0) return 0;
  const penalty = amount * (config.penaltyPercent / 100);
  const interest = config.interestTiers?.length
    ? calculateTieredInterest(amount, daysOverdue, config.interestTiers)
    : amount * (config.monthlyInterestRate / 100 / 30) * daysOverdue;
  return penalty + interest;
}

/**
 * Projeção de leitura (read model), não atributo do domínio Customer — deriva
 * um resumo financeiro a partir dos FinancialTitle/Installment do cliente,
 * sem persistir nada duplicado. Existe apenas para restaurar, na listagem/
 * detalhe de clientes, os dados que a tela antiga (Debtor) já exibia.
 */
export function deriveCustomerSummary(
  financialTitles: FinancialTitleLike[],
  lateFeeConfig: LateFeeConfig = NO_LATE_FEE_CONFIG,
  today: Date = new Date(),
): CustomerSummary {
  let openAmount = 0;
  let oldestOverdueDueDate: Date | null = null;
  let hasInNegotiation = false;
  let hasActive = false;
  let hasOverdue = false;
  let hasAnyTitle = false;
  let platformOpenAmount = 0;
  const productDescriptions = new Set<string>();
  const units = new Set<string>();
  const products = new Map<string, { name: string; unit: string | null }>();
  const platforms = new Set<CollectionPlatform>();

  for (const title of financialTitles) {
    const produto = productOfTitle(title);
    if (produto) productDescriptions.add(produto);
    const unidade = title.unit?.trim();
    if (unidade) units.add(unidade);
    if (produto) products.set(`${produto}|${unidade ?? ''}`, { name: produto, unit: unidade || null });

    // Título de plataforma: só conta para o valor "na plataforma" — fica fora
    // do status e do valor devido à TradeStars.
    const plataforma = platformOfPaymentMethod(title.paymentMethod);
    if (plataforma) {
      platforms.add(plataforma);
      if (!title.isWrittenOff) platformOpenAmount += openAmountOf(title, today, lateFeeConfig).amount;
      continue;
    }

    hasAnyTitle = true;
    if (title.status === 'IN_NEGOTIATION') hasInNegotiation = true;
    else if (ACTIVE_TITLE_STATUSES.has(title.status)) {
      hasActive = true;
      // Vencido conta mesmo em título de distrato: o aluno continua devendo,
      // só o valor é que fica fora de openAmount.
      if (hasOverdueInstallment(title, today)) hasOverdue = true;
    }

    if (title.isWrittenOff) continue;

    const aberto = openAmountOf(title, today, lateFeeConfig);
    openAmount += aberto.amount;
    if (aberto.oldestOverdue && (!oldestOverdueDueDate || aberto.oldestOverdue < oldestOverdueDueDate)) {
      oldestOverdueDueDate = aberto.oldestOverdue;
    }
  }

  let status: CustomerDerivedStatus;
  if (hasInNegotiation) status = 'em_negociacao';
  // Título aberto só com parcela a vencer não é inadimplência. Até 13/11/2026
  // qualquer título aberto virava 'ativo' ("Inadimplente"): com o sync trazendo
  // as futuras e baixando as pagas na origem, quem quitou o atrasado e segue
  // pagando em dia continuava marcado como inadimplente (369 alunos medidos).
  else if (hasActive) status = hasOverdue ? 'ativo' : 'em_dia';
  else if (hasAnyTitle) status = 'quitado';
  else status = 'inativo';

  return {
    openAmount,
    status,
    titlesCount: financialTitles.length,
    oldestOverdueDueDate,
    productDescriptions: [...productDescriptions],
    units: [...units],
    products: [...products.values()],
    platforms: [...platforms],
    platformOpenAmount,
    onlyPlatformDebt: !hasAnyTitle && platforms.size > 0,
  };
}

/**
 * Parcela vencida e não paga: OVERDUE, ou PENDING com vencimento antes de hoje
 * (a futura que venceu e o sync ainda não promoveu). Mesmo corte de
 * openAmountOf e do SQL do dashboard (customer-stats.sql.ts, `tem_vencido`).
 */
function hasOverdueInstallment(title: FinancialTitleLike, today: Date): boolean {
  return (title.installments ?? []).some(
    (installment) =>
      installment.status === 'OVERDUE' ||
      (installment.status === 'PENDING' && new Date(installment.dueDate) < today),
  );
}

// Valor em aberto de um título (com multa e juros nas parcelas vencidas) e a
// parcela vencida mais antiga. Mesma conta para a dívida da TradeStars e para a
// de plataforma.
//
// Só o que JÁ VENCEU (decisão de 05/10/2026): parcela PENDING com vencimento a
// partir de hoje é "a vencer" — aparece no histórico do aluno, mas não é
// inadimplência. Antes não fazia diferença: a origem só mandava parcela vencida.
// Desde então o sync traz também as futuras (parcelas_recebimento), e somá-las
// inflaria o valor devido do aluno e o dashboard. O SQL do dashboard aplica o
// mesmo corte (customer-stats.sql.ts).
function openAmountOf(title: FinancialTitleLike, today: Date, lateFeeConfig: LateFeeConfig) {
  let amount = 0;
  let oldestOverdue: Date | null = null;
  for (const installment of title.installments ?? []) {
    if (!OPEN_INSTALLMENT_STATUSES.has(installment.status)) continue;
    if (installment.status === 'PENDING' && new Date(installment.dueDate) >= today) continue;
    const baseAmount = installment.amount != null ? Number(installment.amount) : 0;
    amount += baseAmount;
    if (installment.status === 'OVERDUE') {
      const dueDate = new Date(installment.dueDate);
      amount += calculateLateFee(baseAmount, dueDate, today, lateFeeConfig);
      if (!oldestOverdue || dueDate < oldestOverdue) oldestOverdue = dueDate;
    }
  }
  return { amount, oldestOverdue };
}
