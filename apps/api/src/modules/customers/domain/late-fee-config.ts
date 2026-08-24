// Faixa de dias em atraso com sua própria taxa mensal. `maxDays: null` marca a
// última faixa (sem teto superior — "acima de X dias"). As faixas são
// aplicadas em sequência: os primeiros `maxDays` dias de atraso usam a
// primeira faixa, os dias seguintes até a próxima `maxDays` usam a segunda,
// e assim por diante.
export interface LateFeeInterestTier {
  maxDays: number | null;
  monthlyRate: number;
}

export interface LateFeeConfig {
  penaltyPercent: number;
  // Taxa única ao mês — usada quando `interestTiers` está vazio/ausente
  // (compatibilidade com configuração antiga, de taxa fixa não escalonada).
  monthlyInterestRate: number;
  // Faixas por tempo em atraso — quando presente e não vazio, tem prioridade
  // sobre `monthlyInterestRate` (ver calculateLateFee em customer-summary.ts).
  interestTiers?: LateFeeInterestTier[];
}

export const NO_LATE_FEE_CONFIG: LateFeeConfig = { penaltyPercent: 0, monthlyInterestRate: 0 };

function parseNonNegativePercent(value: string | undefined): number {
  const parsed = parseFloat(value ?? '');
  return !isNaN(parsed) && parsed >= 0 ? parsed : 0;
}

// Parse best-effort — configuração inválida (JSON quebrado, faixa mal
// formada) é tratada como "sem faixas configuradas", caindo no fallback de
// taxa única, igual a uma chave ausente/vazia.
function parseInterestTiers(value: string | undefined): LateFeeInterestTier[] | undefined {
  if (!value) return undefined;
  try {
    const parsed = JSON.parse(value);
    if (!Array.isArray(parsed) || parsed.length === 0) return undefined;
    const tiers: LateFeeInterestTier[] = parsed.map((t: any) => ({
      maxDays: t?.maxDays === null || t?.maxDays === undefined ? null : Number(t.maxDays),
      monthlyRate: Number(t?.monthlyRate),
    }));
    const isValid = tiers.every((t) => (t.maxDays === null || (Number.isFinite(t.maxDays) && t.maxDays > 0)) && Number.isFinite(t.monthlyRate) && t.monthlyRate >= 0);
    if (!isValid) return undefined;
    return tiers.sort((a, b) => (a.maxDays ?? Infinity) - (b.maxDays ?? Infinity));
  } catch {
    return undefined;
  }
}

/**
 * Lê as chaves globais de multa/juros de atraso do módulo Settings (mesmo
 * padrão de max_discount_percent) — ausentes ou inválidas caem para 0 (ou,
 * no caso das faixas, para a taxa única), ou seja, sem configuração o
 * cálculo de openAmount fica como era antes.
 */
export function resolveLateFeeConfig(settings: Record<string, string>): LateFeeConfig {
  return {
    penaltyPercent: parseNonNegativePercent(settings['late_payment_penalty_percent']),
    monthlyInterestRate: parseNonNegativePercent(settings['late_payment_interest_rate_monthly']),
    interestTiers: parseInterestTiers(settings['late_payment_interest_tiers']),
  };
}
