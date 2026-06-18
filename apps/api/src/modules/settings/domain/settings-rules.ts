export const MAX_KEY_LENGTH = 100;
export const MAX_VALUE_LENGTH = 1000;
export const KEY_PATTERN = /^[a-z][a-z0-9_.-]*$/;

export function validateSettingKey(key: string): string[] {
  const errors: string[] = [];
  if (!key || key.length === 0) errors.push('Chave é obrigatória');
  if (key.length > MAX_KEY_LENGTH) errors.push(`Chave deve ter no máximo ${MAX_KEY_LENGTH} caracteres`);
  if (!KEY_PATTERN.test(key)) errors.push('Chave deve começar com letra minúscula e conter apenas letras, números, _, . ou -');
  return errors;
}

export function validateSettingValue(value: string): string[] {
  const errors: string[] = [];
  if (value === undefined || value === null) errors.push('Valor é obrigatório');
  if (typeof value === 'string' && value.length > MAX_VALUE_LENGTH) {
    errors.push(`Valor deve ter no máximo ${MAX_VALUE_LENGTH} caracteres`);
  }
  return errors;
}
