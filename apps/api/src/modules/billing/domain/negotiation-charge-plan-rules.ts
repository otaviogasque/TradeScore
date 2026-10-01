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
 * Cancelar as cobranças não reabre a geração: o plano continua GENERATED. Reemitir
 * sobre cobrança cancelada é outra decisão (o que fazer com o que já foi pago, se
 * algo foi), e fica fora desta regra de propósito.
 */
export function assertNoGeneratedPlan(plans: Array<{ status: string }>): void {
  if (plans.some((p) => p.status === 'GENERATED')) {
    throw new ResourceConflictException('Esta negociação já tem cobranças geradas.');
  }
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
 * convertido pela cotação que a tela usou, e o backend não tem essa cotação para
 * desfazer a conversão. Com um deles no pedido a soma não é verificável aqui, e a
 * regra não se aplica — limitação conhecida, registrada em vez de escondida.
 */
export function assertChargesMatchProposedAmount(
  proposedAmount: number | string | { toString(): string } | null | undefined,
  items: Array<{ totalValue: number; currency?: string }>,
): void {
  if (proposedAmount === null || proposedAmount === undefined) return;
  if (items.some((i) => i.currency && i.currency !== 'BRL')) return;

  const esperado = emCentavos(proposedAmount);
  const pedido = items.reduce((soma, i) => soma + emCentavos(i.totalValue), 0);
  if (pedido !== esperado) {
    const fmt = (centavos: number) =>
      (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    throw new InvalidOperationException(
      `A soma das formas de pagamento (${fmt(pedido)}) precisa ser igual ao valor da negociação (${fmt(esperado)})`,
    );
  }
}
