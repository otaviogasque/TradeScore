export const MIN_PERCENTAGE = 0;
export const MAX_PERCENTAGE = 100;
export const DEFAULT_COMMISSION_PERCENTAGE = 5;

export function validatePercentage(percentage: number): string[] {
  const errors: string[] = [];
  if (percentage < MIN_PERCENTAGE || percentage > MAX_PERCENTAGE) {
    errors.push(`Percentual deve estar entre ${MIN_PERCENTAGE}% e ${MAX_PERCENTAGE}%`);
  }
  return errors;
}

export function calculateCommission(amountRecovered: number, percentage: number): number {
  if (amountRecovered <= 0 || percentage <= 0) return 0;
  return Math.round(((amountRecovered * percentage) / 100) * 100) / 100;
}
