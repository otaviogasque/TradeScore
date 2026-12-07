import { NegotiationStatus, CLOSEABLE_STATUSES, ARCHIVABLE_STATUSES } from './negotiation-status';
import { InvalidOperationException } from '../../../shared/exceptions/app.exceptions';
import { DEFAULT_MAX_PROPOSED_PERCENT } from './discount-approval-config';

export function canCloseNegotiation(currentStatus: NegotiationStatus): boolean {
  return CLOSEABLE_STATUSES.includes(currentStatus);
}

// Mesmo critério de "ainda não é um estado final" que fecha a negociação — só não
// pode aprovar manualmente algo que já terminou (COMPLETED/CANCELLED).
export function canManuallyApprove(currentStatus: NegotiationStatus): boolean {
  return CLOSEABLE_STATUSES.includes(currentStatus);
}

export function canArchiveNegotiation(currentStatus: NegotiationStatus): boolean {
  return ARCHIVABLE_STATUSES.includes(currentStatus);
}

export function calculateDiscount(
  originalAmount: number,
  proposedAmount: number,
): { discountAmount: number; discountPercent: number } {
  if (originalAmount <= 0) return { discountAmount: 0, discountPercent: 0 };
  const discountAmount = Math.max(0, originalAmount - proposedAmount);
  const discountPercent = (discountAmount / originalAmount) * 100;
  return {
    discountAmount: Math.round(discountAmount * 100) / 100,
    discountPercent: Math.round(discountPercent * 100) / 100,
  };
}

// maxPercent: teto configurável (resolveMaxProposedPercent, padrão 120%).
// Compara em centavos para o próprio valor do teto, digitado na tela, passar.
export function validateProposedAmount(
  originalAmount: number,
  proposedAmount: number,
  maxPercent: number = DEFAULT_MAX_PROPOSED_PERCENT,
): string[] {
  const errors: string[] = [];
  if (proposedAmount <= 0) errors.push('Valor proposto deve ser maior que zero');
  const teto = Math.round(originalAmount * maxPercent) / 100;
  if (Math.round(proposedAmount * 100) / 100 > teto) {
    errors.push(`Valor proposto não pode exceder ${maxPercent}% do valor original`);
  }
  return errors;
}

export function validateInstallments(installments: number, proposedAmount: number): string[] {
  const errors: string[] = [];
  if (installments < 1) errors.push('Número de parcelas deve ser pelo menos 1');
  if (installments > 60) errors.push('Número de parcelas não pode exceder 60');
  const installmentValue = proposedAmount / installments;
  if (installmentValue < 10) {
    errors.push('Valor mínimo por parcela é R$ 10,00');
  }
  return errors;
}

// Bloqueia geração de cobrança/link de pagamento enquanto o desconto acima do
// teto (Setting max_discount_percent_without_approval) não foi aprovado por um
// MANAGER/DEV/ADMIN — ver CreateNegotiationsUseCase (onde PENDING é setado) e
// ApproveNegotiationDiscountUseCase (onde é resolvido).
//
// REJECTED também bloqueia (01/10/2026). Antes só PENDING barrava, e um desconto
// recusado liberava a cobrança no valor recusado — passava despercebido porque não
// havia tela para gerar depois da decisão. A tela de cobranças da negociação passou
// a ter esse botão, e o buraco ficaria à vista de quem usa.
//
// Parcelamento em 24x ou mais (LONG_INSTALLMENTS_APPROVAL_THRESHOLD) usa a MESMA
// aprovação (discountApprovalStatus): a negociação pode ser salva, mas a cobrança
// fica travada até a liderança de Cobrança aprovar — só a mensagem muda.
export function assertDiscountApproved(negotiation: {
  discountApprovalStatus?: string | null;
  plannedInstallments?: number | null;
}): void {
  const longInstallments = requiresInstallmentsApproval(negotiation.plannedInstallments ?? 0);
  if (negotiation.discountApprovalStatus === 'PENDING') {
    throw new InvalidOperationException(
      longInstallments
        ? `Negociação com parcelamento em ${negotiation.plannedInstallments}x aguardando aprovação de um gestor`
        : 'Desconto acima do limite permitido aguardando aprovação de um gestor',
    );
  }
  if (negotiation.discountApprovalStatus === 'REJECTED') {
    throw new InvalidOperationException(
      longInstallments
        ? 'Esta negociação foi recusada. Crie uma nova negociação com outro valor ou parcelamento.'
        : 'O desconto desta negociação foi recusado. Crie uma nova negociação com outro valor.',
    );
  }
}

// A partir de quantas parcelas (somando todas as formas de pagamento da
// negociação, entrada inclusa) o acordo exige aprovação da liderança de Cobrança.
export const LONG_INSTALLMENTS_APPROVAL_THRESHOLD = 24;

export function requiresInstallmentsApproval(installments: number): boolean {
  return installments >= LONG_INSTALLMENTS_APPROVAL_THRESHOLD;
}

/**
 * Parcelamento longo decidido DEPOIS de salvar a negociação (edição do número de
 * parcelas ou geração de cobranças com mais parcelas que o rascunho) também tem de
 * passar pela aprovação — senão bastava salvar com 12x e cobrar em 48x.
 *
 * PENDING/REJECTED não pedem nova aprovação: já estão travadas. APPROVED só cobre
 * até o número de parcelas que estava na negociação quando foi aprovada.
 */
export function needsInstallmentsApproval(
  negotiation: { discountApprovalStatus?: string | null; plannedInstallments?: number | null },
  installments: number,
): boolean {
  if (!requiresInstallmentsApproval(installments)) return false;
  const status = negotiation.discountApprovalStatus;
  if (status === 'PENDING' || status === 'REJECTED') return false;
  if (status === 'APPROVED' && (negotiation.plannedInstallments ?? 0) >= installments) return false;
  return true;
}
