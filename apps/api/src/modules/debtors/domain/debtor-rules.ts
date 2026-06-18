import { DebtorStatus, NEGOTIABLE_STATUSES } from './debtor-status';

export function canStartNegotiation(currentStatus: DebtorStatus): boolean {
  return NEGOTIABLE_STATUSES.includes(currentStatus);
}

export function validateCpfCnpj(value: string): boolean {
  const cleaned = value.replace(/\D/g, '');
  return cleaned.length === 11 || cleaned.length === 14;
}

export function validateDebtAmount(amount: number): string[] {
  const errors: string[] = [];
  if (amount <= 0) errors.push('Valor da dívida deve ser maior que zero');
  if (amount > 10_000_000) errors.push('Valor da dívida excede o limite permitido');
  return errors;
}

export function validateContactInfo(email?: string, phone?: string): string[] {
  const errors: string[] = [];
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.push('Email inválido');
  }
  if (phone && phone.replace(/\D/g, '').length < 10) {
    errors.push('Telefone deve ter ao menos 10 dígitos');
  }
  return errors;
}
