/**
 * Limite da observação livre ao registrar uma negociação ou enviar um
 * comprovante. Igual ao OBSERVACAO_MAX da API (create-negotiation.dto.ts):
 * o servidor recusa acima disso.
 */
export const OBSERVACAO_MAX = 1000;
