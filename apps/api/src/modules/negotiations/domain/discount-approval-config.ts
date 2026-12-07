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

// Teto do valor proposto sobre a dívida (07/12/2026). Era 110% fixo, e a taxa
// normal do Asaas somada aos juros passava disso: a Cobrança não conseguia
// lançar o valor real. Agora é configurável (Configurações), padrão 120%.
export const MAX_PROPOSED_PERCENT_KEY = 'max_proposed_amount_percent';
export const DEFAULT_MAX_PROPOSED_PERCENT = 120;

/** Ausente, inválido ou abaixo de 100% cai no padrão. */
export function resolveMaxProposedPercent(settings: Record<string, string>): number {
  const parsed = parseFloat(settings[MAX_PROPOSED_PERCENT_KEY] ?? '');
  return !isNaN(parsed) && parsed >= 100 ? parsed : DEFAULT_MAX_PROPOSED_PERCENT;
}
