export function validateCpfCnpj(value: string): boolean {
  const cleaned = value.replace(/\D/g, '');
  return cleaned.length === 11 || cleaned.length === 14;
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
