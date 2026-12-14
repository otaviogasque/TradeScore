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
  // Teto do valor proposto sobre a dívida (resolveMaxProposedPercent): abaixo de
  // 100% impediria cobrar a própria dívida.
  max_proposed_amount_percent: { min: 100, max: 200 },
  late_payment_penalty_percent: { min: 0, max: 100 },
  late_payment_interest_rate_monthly: { min: 0, max: 100 },
};

// Chave que guarda as faixas de juros por tempo em atraso — ver
// LateFeeInterestTier/resolveLateFeeConfig. Valor é um JSON stringificado
// (a tabela settings é key-value simples, sem coluna estruturada) no formato
// [{"maxDays": 30, "monthlyRate": 1}, {"maxDays": 60, "monthlyRate": 2}, {"maxDays": null, "monthlyRate": 3}]
// — `maxDays: null` só é permitido na última faixa (sem teto).
export const LATE_PAYMENT_INTEREST_TIERS_KEY = 'late_payment_interest_tiers';

function validateInterestTiersValue(value: string): string[] {
  let parsed: any;
  try {
    parsed = JSON.parse(value);
  } catch {
    return [`Valor de "${LATE_PAYMENT_INTEREST_TIERS_KEY}" deve ser um JSON válido`];
  }
  if (!Array.isArray(parsed) || parsed.length === 0) {
    return [`Valor de "${LATE_PAYMENT_INTEREST_TIERS_KEY}" deve ser uma lista não vazia de faixas`];
  }

  const errors: string[] = [];
  let previousMaxDays = 0;
  parsed.forEach((tier, index) => {
    const label = `faixa ${index + 1}`;
    const rate = Number(tier?.monthlyRate);
    if (!Number.isFinite(rate) || rate < 0 || rate > 100) {
      errors.push(`${label}: taxa mensal deve ser um número entre 0 e 100`);
    }
    const isLast = index === parsed.length - 1;
    const maxDays = tier?.maxDays;
    if (maxDays === null || maxDays === undefined) {
      if (!isLast) errors.push(`${label}: só a última faixa pode ficar sem teto de dias`);
    } else {
      const days = Number(maxDays);
      if (!Number.isFinite(days) || days <= previousMaxDays) {
        errors.push(`${label}: teto de dias deve ser maior que o da faixa anterior (${previousMaxDays})`);
      } else {
        previousMaxDays = days;
      }
    }
  });
  return errors;
}

export function validateSettingValueForKey(key: string, value: string): string[] {
  const errors = validateSettingValue(value);
  if (key === LATE_PAYMENT_INTEREST_TIERS_KEY) return [...errors, ...validateInterestTiersValue(value)];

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
