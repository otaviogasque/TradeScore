export function validatePassword(password: string): string[] {
  const errors: string[] = [];
  if (password.length < 6) errors.push('Senha deve ter pelo menos 6 caracteres');
  if (password.length > 100) errors.push('Senha muito longa');
  return errors;
}

export function validateEmail(email: string): string[] {
  const errors: string[] = [];
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.push('Email inválido');
  }
  return errors;
}

export function validateName(name: string): string[] {
  const errors: string[] = [];
  if (!name || name.trim().length < 2) errors.push('Nome deve ter pelo menos 2 caracteres');
  if (name.length > 100) errors.push('Nome muito longo');
  return errors;
}
