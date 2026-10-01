import { NegotiationStatus, CLOSEABLE_STATUSES, ARCHIVABLE_STATUSES } from './negotiation-status';
import { InvalidOperationException } from '../../../shared/exceptions/app.exceptions';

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

export function validateProposedAmount(originalAmount: number, proposedAmount: number): string[] {
  const errors: string[] = [];
  if (proposedAmount <= 0) errors.push('Valor proposto deve ser maior que zero');
  if (proposedAmount > originalAmount * 1.1) {
    errors.push('Valor proposto não pode exceder 110% do valor original');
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
export function assertDiscountApproved(negotiation: { discountApprovalStatus?: string | null }): void {
  if (negotiation.discountApprovalStatus === 'PENDING') {
    throw new InvalidOperationException(
      'Desconto acima do limite permitido aguardando aprovação de um gestor',
    );
  }
  if (negotiation.discountApprovalStatus === 'REJECTED') {
    throw new InvalidOperationException(
      'O desconto desta negociação foi recusado. Crie uma nova negociação com outro valor.',
    );
  }
}
