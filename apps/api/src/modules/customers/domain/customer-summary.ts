import { LateFeeConfig, NO_LATE_FEE_CONFIG } from './late-fee-config';

export type CustomerDerivedStatus = 'ativo' | 'em_negociacao' | 'quitado' | 'inativo';

export interface CustomerSummary {
  openAmount: number;
  status: CustomerDerivedStatus;
  titlesCount: number;
  oldestOverdueDueDate: Date | null;
}

interface InstallmentLike {
  status: string;
  amount: any;
  dueDate: Date;
}

interface FinancialTitleLike {
  status: string;
  isWrittenOff: boolean;
  installments?: InstallmentLike[];
}

const OPEN_INSTALLMENT_STATUSES = new Set(['PENDING', 'OVERDUE']);
const ACTIVE_TITLE_STATUSES = new Set(['OPEN', 'PARTIALLY_PAID']);
const MS_PER_DAY = 1000 * 60 * 60 * 24;

/**
 * Multa fixa (uma vez, ao entrar em atraso) + juros simples ao mês, pro-rata
 * por dia corrido de atraso — não é composto. Parcelas PENDING (ainda não
 * vencidas) nunca recebem acréscimo.
 */
function calculateLateFee(amount: number, dueDate: Date, today: Date, config: LateFeeConfig): number {
  const daysOverdue = Math.floor((today.getTime() - dueDate.getTime()) / MS_PER_DAY);
  if (daysOverdue <= 0) return 0;
  const penalty = amount * (config.penaltyPercent / 100);
  const dailyInterestRate = config.monthlyInterestRate / 100 / 30;
  const interest = amount * dailyInterestRate * daysOverdue;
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

  for (const title of financialTitles) {
    hasAnyTitle = true;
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

  return { openAmount, status, titlesCount: financialTitles.length, oldestOverdueDueDate };
}
