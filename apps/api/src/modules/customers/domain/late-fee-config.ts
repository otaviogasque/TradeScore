export interface LateFeeConfig {
  penaltyPercent: number;
  monthlyInterestRate: number;
}

export const NO_LATE_FEE_CONFIG: LateFeeConfig = { penaltyPercent: 0, monthlyInterestRate: 0 };

function parseNonNegativePercent(value: string | undefined): number {
  const parsed = parseFloat(value ?? '');
  return !isNaN(parsed) && parsed >= 0 ? parsed : 0;
}

/**
 * Lê as chaves globais de multa/juros de atraso do módulo Settings (mesmo
 * padrão de max_discount_percent) — ausentes ou inválidas caem para 0, ou
 * seja, sem configuração o cálculo de openAmount fica como era antes.
 */
export function resolveLateFeeConfig(settings: Record<string, string>): LateFeeConfig {
  return {
    penaltyPercent: parseNonNegativePercent(settings['late_payment_penalty_percent']),
    monthlyInterestRate: parseNonNegativePercent(settings['late_payment_interest_rate_monthly']),
  };
}
