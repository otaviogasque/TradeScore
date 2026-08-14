export const MIN_PERCENTAGE = 0;
export const MAX_PERCENTAGE = 100;
export const DEFAULT_COMMISSION_PERCENTAGE = 5;

/**
 * Chave de comparação de forma de pagamento: sem acento, sem caixa, sem espaço
 * duplicado ou nas pontas.
 *
 * Existe porque a regra de comissão é casada contra `FinancialTitle.paymentMethod`,
 * que é texto livre vindo da origem financeira — e essa origem grava a MESMA forma
 * de pagamento com grafias diferentes. Medido na base: 48 valores distintos que
 * colapsam para 25 ao normalizar; "Cartão de Crédito Recorrente" aparece em 8
 * variações ("CARTÃO DE CRÉDITO RECORRENTE", "cartão de credito recorrente",
 * "Cartão de crédito Recorrente ", …).
 *
 * Com comparação exata, uma regra cadastrada cobria uma grafia e ignorava as
 * outras sete — a taxa configurada simplesmente não era aplicada e a comissão caía
 * no padrão do sistema, sem erro nenhum aparecendo.
 */
export function normalizePaymentMethodKey(value: string | null | undefined): string {
  return (value ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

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
