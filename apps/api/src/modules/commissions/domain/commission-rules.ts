export const MIN_COMMISSION_RATE = 0;
export const MAX_COMMISSION_RATE = 100;
export const DEFAULT_COMMISSION_RATE = 5;

export function validateCommissionRate(rate: number): string[] {
  const errors: string[] = [];
  if (rate < MIN_COMMISSION_RATE || rate > MAX_COMMISSION_RATE) {
    errors.push(`Taxa de comissão deve estar entre ${MIN_COMMISSION_RATE}% e ${MAX_COMMISSION_RATE}%`);
  }
  return errors;
}

export function calculateCommission(amountRecovered: number, rate: number): number {
  if (amountRecovered <= 0 || rate <= 0) return 0;
  return Math.round((amountRecovered * rate) / 100 * 100) / 100;
}
