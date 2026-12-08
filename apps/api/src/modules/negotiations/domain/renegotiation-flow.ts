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
 *
 * Exceção (28/11/2026): quitação com desconto (ver isDiscountedSettlement) não
 * tem termo — o boleto único da quitação sai na hora, e a negociação conclui
 * quando o pagamento é confirmado (saldo zerado, NegotiationsRepository).
 */

export const TERM_STATUS = { PENDING: 'PENDING', OK: 'OK' } as const;
export type TermStatus = (typeof TERM_STATUS)[keyof typeof TERM_STATUS];

export function isDeferrableBoleto(item: { method: string; gateway?: string | null; isDownPayment?: boolean }): boolean {
  return item.method === 'BOLETO' && !item.isDownPayment && item.gateway !== 'MANUAL';
}

interface PlanWithCharges {
  isDownPayment: boolean;
  status: string;
  installments?: number;
  charges: Array<{ status: string }>;
}

interface NegotiationForSettlement {
  plannedInstallments?: number | null;
  originalAmount?: unknown;
  proposedAmount?: unknown;
  discountAmount?: unknown;
}

// Planos que não emitiram nada (falha de gateway, forma sem gateway) não contam
// no formato do acordo: uma nova tentativa grava planos novos ao lado deles.
const PLANOS_SEM_EMISSAO = ['FAILED', 'SKIPPED'];

/**
 * Quitação com desconto: o aluno paga a dívida inteira com desconto, de uma vez
 * — uma única parcela, sem linha de entrada. Não há boleto futuro nem acordo de
 * parcelamento a formalizar, então o termo de renegociação não se aplica
 * (pedido da Cobrança, 28/11/2026). Renegociação parcelada segue exigindo o termo.
 *
 * Com `plans` (planos de cobrança já gravados ou o pedido de geração), confere
 * também o formato real do pagamento: a negociação pode ter sido salva com 1
 * parcela e as cobranças digitadas de outro jeito na tela de cobranças.
 */
export function isDiscountedSettlement(
  negotiation: NegotiationForSettlement,
  plans?: Array<{ isDownPayment?: boolean; installments?: number; status?: string }>,
): boolean {
  if ((negotiation.plannedInstallments ?? 0) !== 1) return false;

  const original = Number(negotiation.originalAmount ?? 0);
  const proposed = Number(negotiation.proposedAmount ?? 0);
  const desconto = Number(negotiation.discountAmount ?? 0);
  const temDesconto = desconto > 0 || (proposed > 0 && proposed < original);
  if (!temDesconto) return false;

  if (!plans) return true;
  const validos = plans.filter((p) => !p.status || !PLANOS_SEM_EMISSAO.includes(p.status));
  if (validos.length === 0) return true;
  if (validos.some((p) => p.isDownPayment)) return false;
  return validos.reduce((soma, p) => soma + (p.installments ?? 1), 0) === 1;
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
  negotiation: { termStatus?: string | null } & NegotiationForSettlement,
  plans: PlanWithCharges[],
  validatedReceipts = 0,
): string | null {
  if (!isDownPaymentPaid(plans, validatedReceipts)) {
    return 'Aguardando o pagamento da entrada (cobrança confirmada ou comprovante validado). Os boletos futuros são gerados depois disso, com o termo de renegociação OK.';
  }
  // Quitação com desconto não tem termo: o boleto único sai na hora.
  if (isDiscountedSettlement(negotiation, plans)) return null;
  if (negotiation.termStatus !== TERM_STATUS.OK) {
    return 'Aguardando o termo de renegociação assinado. Marque o termo como OK para gerar os boletos futuros.';
  }
  return null;
}

/**
 * O que a aprovação manual faz (decisão de 07/12/2026). Até então ela quitava a
 * negociação inteira: numa renegociação parcelada, o comprovante da ENTRADA
 * bastava para o acordo todo virar pago, as parcelas originais virarem "Pago"
 * e as cobranças futuras serem canceladas.
 *
 *   - FULL: pagamento único (uma parcela, sem entrada). O comprovante validado
 *     cobre o acordo inteiro: quita, como sempre foi.
 *   - DOWN_PAYMENT: parcelado com entrada. Registra como recebido só o valor da
 *     entrada que ainda não entrou (amountRecovered já conta o que foi pago), e
 *     o acordo segue com as parcelas pelas cobranças. Uma segunda aprovação não
 *     registra de novo: o recebido já cobre a entrada.
 *   - BLOCKED: parcelado sem entrada, ou entrada já registrada. Não há o que o
 *     comprovante prove sozinho; as parcelas baixam pelas próprias cobranças.
 */
export type ManualApprovalMode =
  | { kind: 'FULL' }
  | { kind: 'DOWN_PAYMENT'; amount: number }
  | { kind: 'BLOCKED'; reason: string };

interface PlanForApproval {
  isDownPayment: boolean;
  status: string;
  installments?: number | null;
  totalValue: unknown;
  totalValueBrl?: unknown;
}

/**
 * Pagamento único: o acordo é uma parcela só, sem entrada — o aluno pagando uma
 * parcela (ou a dívida toda) de uma vez. Não é renegociação de cronograma.
 * Planos FAILED/SKIPPED não contam; sem plano válido, vale o planejado.
 *
 * Usado na aprovação manual (quita) e no rótulo da parcela coberta, que mostra
 * "Pagamento em análise" em vez de "Renegociado" (07/12/2026).
 */
export function isSinglePaymentAgreement(
  negotiation: { plannedInstallments?: number | null },
  plans: Array<{ isDownPayment: boolean; status: string; installments?: number | null }>,
): boolean {
  const validos = plans.filter((p) => !PLANOS_SEM_EMISSAO.includes(p.status));
  const totalParcelas = validos.length > 0
    ? validos.reduce((soma, p) => soma + (p.installments ?? 1), 0)
    : negotiation.plannedInstallments ?? 1;
  return totalParcelas <= 1;
}

export function manualApprovalMode(
  negotiation: { plannedInstallments?: number | null; amountRecovered?: unknown },
  plans: PlanForApproval[],
): ManualApprovalMode {
  if (isSinglePaymentAgreement(negotiation, plans)) return { kind: 'FULL' };

  const validos = plans.filter((p) => !PLANOS_SEM_EMISSAO.includes(p.status));
  const entradas = validos.filter((p) => p.isDownPayment);

  if (entradas.length === 0) {
    return {
      kind: 'BLOCKED',
      reason:
        'Acordo parcelado sem entrada: a aprovação manual não se aplica. Cada parcela é baixada pela própria cobrança (pagamento confirmado ou confirmação manual com comprovante).',
    };
  }

  // Valor da entrada em reais: entrada em moeda estrangeira guarda o equivalente.
  const valorEntrada = entradas.reduce(
    (soma, p) => soma + Number(p.totalValueBrl ?? p.totalValue ?? 0),
    0,
  );
  const jaRecebido = Number(negotiation.amountRecovered ?? 0);
  const falta = Math.round((valorEntrada - jaRecebido) * 100) / 100;
  if (falta <= 0) {
    return {
      kind: 'BLOCKED',
      reason:
        'A entrada desta renegociação já foi registrada. As demais parcelas são baixadas pelas próprias cobranças.',
    };
  }
  return { kind: 'DOWN_PAYMENT', amount: falta };
}
