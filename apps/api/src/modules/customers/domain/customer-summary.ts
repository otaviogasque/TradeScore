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

/**
 * Projeção de leitura (read model), não atributo do domínio Customer — deriva
 * um resumo financeiro a partir dos FinancialTitle/Installment do cliente,
 * sem persistir nada duplicado. Existe apenas para restaurar, na listagem/
 * detalhe de clientes, os dados que a tela antiga (Debtor) já exibia.
 */
export function deriveCustomerSummary(financialTitles: FinancialTitleLike[]): CustomerSummary {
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
      openAmount += installment.amount != null ? Number(installment.amount) : 0;
      if (installment.status === 'OVERDUE') {
        const dueDate = new Date(installment.dueDate);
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
