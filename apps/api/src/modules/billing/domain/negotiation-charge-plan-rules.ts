import { InvalidOperationException, ResourceConflictException } from '../../../shared/exceptions/app.exceptions';

/**
 * Regras para gerar as cobranças de uma negociação já salva.
 *
 * Até 01/10/2026 as cobranças só nasciam na tela de criar negociação, logo depois
 * de salvar o rascunho, e nada aqui conferia o pedido contra a negociação. Duas
 * consequências, ambas medidas no código:
 *
 * - quem saía da tela antes de gerar (ou esperava a aprovação do desconto) ficava
 *   com uma negociação sem cobrança e sem caminho para criá-la;
 * - a soma das formas de pagamento não precisava bater com o valor aprovado. Dava
 *   para salvar o rascunho com 10% de desconto, mexer nos valores e emitir com 50%
 *   — a aprovação de desconto olhava um número e a cobrança saía com outro.
 *
 * A geração agora também acontece na tela de cobranças da negociação, com as
 * formas de pagamento digitadas de novo. Por isso as regras abaixo valem para os
 * dois caminhos: a tela não é o lugar de garantir dinheiro.
 */

const STATUS_SEM_COBRANCA_NOVA = ['CANCELLED', 'COMPLETED'];

export function assertNegotiationAcceptsCharges(negotiation: { status?: string | null }): void {
  if (negotiation.status && STATUS_SEM_COBRANCA_NOVA.includes(negotiation.status)) {
    throw new InvalidOperationException(
      negotiation.status === 'CANCELLED'
        ? 'Negociação cancelada não recebe cobrança nova'
        : 'Negociação concluída não recebe cobrança nova',
    );
  }
}

/**
 * Uma negociação gera suas cobranças uma vez. Plano GENERATED = já existe
 * cobrança emitida, e gerar de novo duplicaria o que o aluno recebe para pagar.
 * FAILED e SKIPPED não contam: nenhuma cobrança saiu deles, e tentar de novo é
 * justamente o que a tela de cobranças oferece.
 *
 * PENDING recente também recusa: é outra requisição gerando agora (ver abaixo).
 *
 * Cancelar as cobranças não reabre a geração: o plano continua GENERATED. Reemitir
 * sobre cobrança cancelada é outra decisão (o que fazer com o que já foi pago, se
 * algo foi), e fica fora desta regra de propósito.
 *
 * AWAITING_RELEASE conta como gerado: o boleto futuro já está combinado e sai
 * sozinho quando a entrada for paga e o termo estiver OK. Gerar de novo criaria
 * um segundo cronograma.
 */
export function assertNoGeneratedPlan(
  plans: Array<{ status: string; updatedAt?: Date | string | null }>,
  agora: Date = new Date(),
): void {
  if (plans.some((p) => p.status === 'GENERATED' || p.status === 'AWAITING_RELEASE')) {
    throw new ResourceConflictException('Esta negociação já tem cobranças geradas.');
  }
  if (plans.some((p) => p.status === 'PENDING' && !geracaoAbandonada(p, agora))) {
    throw new ResourceConflictException(
      'As cobranças desta negociação já estão sendo geradas. Aguarde alguns instantes e atualize a tela.',
    );
  }
}

/**
 * Plano PENDING = outra requisição está no meio da geração (ver
 * NegotiationChargePlansRepository.createClaimingNegotiation, OBS-002 de 10/11/2026).
 * Ele só vira GENERATED/FAILED/SKIPPED no fim do laço. Se a função morreu no
 * meio (timeout da Vercel, 300 s), o PENDING fica para sempre — passado este
 * prazo ele deixa de travar a negociação, senão nunca mais daria para gerar.
 *
 * O prazo conta de updatedAt (quando o plano virou PENDING), não de createdAt:
 * o boleto futuro nasce AWAITING_RELEASE e só vira PENDING na liberação
 * (claimAwaitingRelease), às vezes dias depois. Contando da criação, esse
 * PENDING já nasceria "abandonado" e não travaria uma geração em paralelo.
 *
 * Sem data, trava: é o lado seguro (duplicar cobrança é pior que pedir para
 * tentar de novo).
 */
export const GERACAO_PENDENTE_VALIDA_MS = 10 * 60 * 1000;

function geracaoAbandonada(plan: { updatedAt?: Date | string | null }, agora: Date): boolean {
  if (!plan.updatedAt) return false;
  const viraPendente = new Date(plan.updatedAt).getTime();
  if (Number.isNaN(viraPendente)) return false;
  return agora.getTime() - viraPendente > GERACAO_PENDENTE_VALIDA_MS;
}

const emCentavos = (valor: number | string | { toString(): string }) =>
  Math.round(Number(valor.toString()) * 100);

/**
 * A soma das formas de pagamento tem de ser o valor proposto da negociação — o
 * mesmo sobre o qual o desconto foi calculado e, se passou do limite, aprovado.
 *
 * Comparação em centavos e exata: os dois lados vêm com duas casas (o banco grava
 * `Decimal(12,2)`), então qualquer diferença é valor diferente, não arredondamento.
 *
 * Itens em moeda estrangeira (cartão PayPal em USD/EUR/GBP) chegam com o valor já
 * convertido pela cotação que a tela usou. Até 02/10/2026 a soma pulava esses
 * itens — bastava um cartão PayPal em dólar no pedido para cobrar qualquer valor
 * (VULN-006). Agora o servidor busca a cotação na mesma fonte (FxRatesAdapter),
 * converte de volta para reais e soma tudo.
 *
 * A comparação desses itens tem folga de TOLERANCIA_CAMBIO sobre a parte em
 * moeda estrangeira: a cotação vira uma vez por dia, e a tela pode ter buscado
 * antes da virada. Fora dela, ou sem cotação disponível, o pedido é recusado —
 * não dá para conferir, então não passa.
 */
export const TOLERANCIA_CAMBIO = 0.02;

export function assertChargesMatchProposedAmount(
  proposedAmount: number | string | { toString(): string } | null | undefined,
  items: Array<{ totalValue: number; currency?: string; totalValueBrl?: number }>,
  rates: Partial<Record<string, number>> | null = null,
): void {
  if (proposedAmount === null || proposedAmount === undefined) {
    throw new InvalidOperationException('Negociação sem valor proposto: não é possível conferir as cobranças');
  }

  const estrangeira = (i: { currency?: string }) => Boolean(i.currency && i.currency !== 'BRL');
  let pedido = 0;
  let folga = 0;
  for (const item of items) {
    if (!estrangeira(item)) {
      pedido += emCentavos(item.totalValue);
      continue;
    }
    const taxa = rates?.[item.currency as string];
    if (!taxa || !(taxa > 0)) {
      throw new InvalidOperationException(
        `Não foi possível conferir a cotação de ${item.currency} agora. Tente de novo em instantes ou gere a cobrança em reais.`,
      );
    }
    const emReais = emCentavos(item.totalValue / taxa);
    // Valor em R$ informado pela equipe: é ele que abate da negociação, então não
    // pode fugir da cotação além da mesma folga — senão bastava declarar R$ 10
    // para um link de US$ 200 (ou o contrário) e mexer no valor recuperado.
    if (item.totalValueBrl != null && Math.abs(emCentavos(item.totalValueBrl) - emReais) > Math.ceil(emReais * TOLERANCIA_CAMBIO)) {
      throw new InvalidOperationException(
        `O valor em reais informado para ${item.currency} está muito diferente da cotação do dia. Confira o valor em R$.`,
      );
    }
    pedido += emReais;
    folga += Math.ceil(emReais * TOLERANCIA_CAMBIO);
  }

  const esperado = emCentavos(proposedAmount);
  if (Math.abs(pedido - esperado) > folga) {
    const fmt = (centavos: number) =>
      (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    throw new InvalidOperationException(
      `A soma das formas de pagamento (${fmt(pedido)}) precisa ser igual ao valor da negociação (${fmt(esperado)})`,
    );
  }
}

