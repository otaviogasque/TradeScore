// Mascara campos que normalmente carregam dado de cartão antes de logar um body
// de terceiro (gateway) que não temos como garantir que nunca inclua isso — ver
// achado de auditoria: erro 4xx da Cielo poderia, em cenário não previsto, ecoar
// PAN/CVV no corpo da resposta.
const SENSITIVE_KEYS = new Set([
  'number', 'cardnumber', 'card_number', 'pan',
  'securitycode', 'security_code', 'cvv', 'cvc',
  'password', 'token', 'accesstoken', 'access_token',
]);

export function sanitizeForLog(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sanitizeForLog);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, v] of Object.entries(value as Record<string, unknown>)) {
      out[key] = SENSITIVE_KEYS.has(key.toLowerCase()) ? '[REDACTED]' : sanitizeForLog(v);
    }
    return out;
  }
  return value;
}
