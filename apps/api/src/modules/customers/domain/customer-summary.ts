import { LateFeeConfig, NO_LATE_FEE_CONFIG } from './late-fee-config';

export type CustomerDerivedStatus = 'ativo' | 'em_negociacao' | 'quitado' | 'inativo';

export interface CustomerSummary {
  openAmount: number;
  status: CustomerDerivedStatus;
  titlesCount: number;
  oldestOverdueDueDate: Date | null;
  // Produtos em que o cliente está em débito — ver productOfTitle.
  productDescriptions: string[];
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
  let hasAnyTitle = false;
  const productDescriptions = new Set<string>();

  for (const title of financialTitles) {
    hasAnyTitle = true;
    const produto = productOfTitle(title);
    if (produto) productDescriptions.add(produto);
    if (title.status === 'IN_NEGOTIATION') hasInNegotiation = true;
    else if (ACTIVE_TITLE_STATUSES.has(title.status)) hasActive = true;

    if (title.isWrittenOff) continue;

    for (const installment of title.installments ?? []) {
      if (!OPEN_INSTALLMENT_STATUSES.has(installment.status)) continue;
      const baseAmount = installment.amount != null ? Number(installment.amount) : 0;
      openAmount += baseAmount;
      if (installment.status === 'OVERDUE') {
        const dueDate = new Date(installment.dueDate);
        openAmount += calculateLateFee(baseAmount, dueDate, today, lateFeeConfig);
        if (!oldestOverdueDueDate || dueDate < oldestOverdueDueDate) oldestOverdueDueDate = dueDate;
      }
    }
  }

  let status: CustomerDerivedStatus;
  if (hasInNegotiation) status = 'em_negociacao';
  else if (hasActive) status = 'ativo';
  else if (hasAnyTitle) status = 'quitado';
  else status = 'inativo';

  return {
    openAmount,
    status,
    titlesCount: financialTitles.length,
    oldestOverdueDueDate,
    productDescriptions: [...productDescriptions],
  };
}
