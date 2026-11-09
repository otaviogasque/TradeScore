import { Transform } from 'class-transformer';

/**
 * Observação livre ao registrar uma negociação ou enviar um comprovante
 * (abatimento, pagamento parcial, combinado específico). Mesmo limite do front
 * (apps/web/src/lib/utils/observacao.ts).
 */
export const OBSERVACAO_MAX = 1000;

export const OBSERVACAO_MAX_MESSAGE = `A observação pode ter no máximo ${OBSERVACAO_MAX} caracteres.`;

/** Tira espaços das pontas; só espaços vira "sem observação" (undefined). */
export const TrimObservacao = () =>
  Transform(({ value }) => (typeof value === 'string' ? value.trim() || undefined : value));
