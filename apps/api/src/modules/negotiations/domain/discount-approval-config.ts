const DEFAULT_MAX_DISCOUNT_PERCENT = 15;

/**
 * Lê a chave global de teto de desconto do módulo Settings — já existia como
 * campo na tela (Settings.tsx > PREDEFINED_KEYS > "Desconto Máximo (%)"), só
 * não era lida em lugar nenhum do backend até este ponto. Ausente ou inválida
 * cai no default de 15%.
 */
export function resolveMaxDiscountPercent(settings: Record<string, string>): number {
  const parsed = parseFloat(settings['max_discount_percent'] ?? '');
  return !isNaN(parsed) && parsed >= 0 ? parsed : DEFAULT_MAX_DISCOUNT_PERCENT;
}
