/**
 * Ordem da renegociação (definida em 13/11/2026):
 *
 *   1. Negociação (com aprovação da liderança quando passa do limite)
 *   2. Pagamento da entrada
 *   3. Termo de renegociação assinado ("OK")
 *   4. Lançamento: os boletos futuros são gerados
 *
 * A entrada é cobrada na hora. Os boletos que NÃO são entrada ficam guardados
 * (plano AWAITING_RELEASE) e só vão para o gateway quando a entrada estiver paga
 * e o termo estiver OK — ver ReleaseDeferredBoletosService, que roda sozinho
 * quando o termo é marcado ou quando a cobrança da entrada é confirmada.
 *
 * Só boleto de gateway espera. PIX/cartão seguem como antes, e boleto "manual"
 * (gateway=MANUAL) não emite nada fora do sistema — não há o que segurar.
 */

export const TERM_STATUS = { PENDING: 'PENDING', OK: 'OK' } as const;
export type TermStatus = (typeof TERM_STATUS)[keyof typeof TERM_STATUS];

export function isDeferrableBoleto(item: { method: string; gateway?: string | null; isDownPayment?: boolean }): boolean {
  return item.method === 'BOLETO' && !item.isDownPayment && item.gateway !== 'MANUAL';
}

interface PlanWithCharges {
  isDownPayment: boolean;
  status: string;
  charges: Array<{ status: string }>;
}

/**
 * Entrada paga = toda cobrança das linhas de entrada CONFIRMED, OU um comprovante
 * da negociação validado pela liderança. O comprovante cobre o aluno que pagou a
 * entrada por fora (PIX direto, transferência): a cobrança da Asaas continua
 * PENDING, mas o pagamento está comprovado. Antes dos boletos futuros, o único
 * pagamento da negociação é a entrada — então o comprovante validado é dela.
 *
 * Sem linha de entrada na negociação, não há o que esperar. Linha de entrada que
 * não gerou cobrança (FAILED/SKIPPED) só passa com comprovante validado.
 */
export function isDownPaymentPaid(plans: PlanWithCharges[], validatedReceipts = 0): boolean {
  const entradas = plans.filter((p) => p.isDownPayment);
  if (entradas.length === 0) return true;
  if (validatedReceipts > 0) return true;
  return entradas.every(
    (p) => p.charges.length > 0 && p.charges.every((c) => c.status === 'CONFIRMED'),
  );
}

/**
 * Por que os boletos futuros ainda não podem ser gerados — ou null se podem.
 * A mensagem vai para a tela como está, então diz o próximo passo.
 */
export function boletoReleaseBlocker(
  negotiation: { termStatus?: string | null },
  plans: PlanWithCharges[],
  validatedReceipts = 0,
): string | null {
  if (!isDownPaymentPaid(plans, validatedReceipts)) {
    return 'Aguardando o pagamento da entrada (cobrança confirmada ou comprovante validado). Os boletos futuros são gerados depois disso, com o termo de renegociação OK.';
  }
  if (negotiation.termStatus !== TERM_STATUS.OK) {
    return 'Aguardando o termo de renegociação assinado. Marque o termo como OK para gerar os boletos futuros.';
  }
  return null;
}
