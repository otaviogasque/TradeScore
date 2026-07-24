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

// Chaves numéricas conhecidas que alimentam cálculo financeiro (ver
// resolveMaxDiscountPercent/resolveLateFeeConfig) — sem um teto aqui, um
// MANAGER podia gravar um valor absurdo (ex.: max_discount_percent=99999) que
// só seria "validado" no momento de uso, já tarde demais.
const PERCENT_RANGE_KEYS: Record<string, { min: number; max: number }> = {
  max_discount_percent: { min: 0, max: 100 },
  late_payment_penalty_percent: { min: 0, max: 100 },
  late_payment_interest_rate_monthly: { min: 0, max: 100 },
};

export function validateSettingValueForKey(key: string, value: string): string[] {
  const errors = validateSettingValue(value);
  const range = PERCENT_RANGE_KEYS[key];
  if (!range) return errors;

  const parsed = parseFloat(value);
  if (isNaN(parsed)) {
    errors.push(`Valor de "${key}" deve ser numérico`);
  } else if (parsed < range.min || parsed > range.max) {
    errors.push(`Valor de "${key}" deve estar entre ${range.min} e ${range.max}`);
  }
  return errors;
}
