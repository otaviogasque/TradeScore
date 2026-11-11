import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { ChargeStatus, PaymentAttemptStatus, PaymentEventType, Prisma } from '@prisma/client';
import { chargeStatusForAttempt } from '../domain/charge-rules';
import { NegotiationsRepository } from '../../negotiations/infra/negotiations.repository';
import { NegotiationCompletionSideEffectsService } from '../../negotiations/application/negotiation-completion-side-effects.service';
import { completeCoveredInstallmentsTx } from '../../negotiations/domain/negotiation-installments';

const TERMINAL_CHARGE_STATUSES: ChargeStatus[] = ['CONFIRMED', 'CANCELLED', 'FAILED', 'REFUNDED', 'EXPIRED'];
const IDEMPOTENCY_ALLOWS_NEW_CHARGE_STATUSES: ChargeStatus[] = ['CANCELLED', 'EXPIRED', 'FAILED'];

interface PaymentConfirmationResult {
  justCompleted: boolean;
  negotiation?: any;
}

interface RefundReversalResult {
  negotiationId: string;
  amountRecovered: number;
}

/**
 * Quanto o pagamento abate da negociação, em REAIS. O valor recuperado
 * (amountRecovered) é em R$ e alimenta comissão, dashboard, relatórios e o
 * BigQuery; em pagamento estrangeiro (PayPal em USD/EUR/GBP) totalAmount está na
 * moeda do link — somá-lo direto contava US$ 200 como R$ 200 e a negociação nunca
 * concluía. Sem o equivalente gravado (pagamentos anteriores a ele), mantém o
 * comportamento antigo.
 */
export function recoveryAmountBrl(payment: {
  totalAmount: Prisma.Decimal | number;
  currency?: string | null;
  totalAmountBrl?: Prisma.Decimal | number | null;
}): Prisma.Decimal | number {
  const estrangeiro = payment.currency && payment.currency !== 'BRL';
  return estrangeiro && payment.totalAmountBrl != null ? payment.totalAmountBrl : payment.totalAmount;
}

@Injectable()
export class ChargesRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly negotiationsRepository: NegotiationsRepository,
    private readonly negotiationCompletionSideEffects: NegotiationCompletionSideEffectsService,
  ) {}

  // Chamado fora da transação de confirmação (é best-effort — notificação/comissão
  // não podem derrubar a confirmação do pagamento em si). A baixa de saldo devedor
  // em si (registerRecoveryTx + completeCoveredInstallmentsTx) já rodou dentro da
  // mesma transação da Charge/Payment — só o efeito colateral fica de fora.
  private fireCompletionSideEffects(result: PaymentConfirmationResult): void {
    if (result.justCompleted && result.negotiation) {
      this.negotiationCompletionSideEffects.handle(result.negotiation, 'concluido').catch(() => {});
    }
  }

  // Mesma ideia de fireCompletionSideEffects, pro caminho inverso (estorno):
  // reduz a comissão já lançada — best-effort, fora da transação do estorno em si.
  private fireRefundReversalSideEffects(refundReversal?: RefundReversalResult): void {
    if (!refundReversal) return;
    this.negotiationCompletionSideEffects
      .reverseForRefund(refundReversal.negotiationId, refundReversal.amountRecovered)
      .catch(() => {});
  }

  // Roda dentro da MESMA transação da Charge/Payment: nunca existe um estado onde
  // o pagamento está CONFIRMED mas a negociação/parcelas cobertas não refletem isso.
  private async registerNegotiationRecoveryTx(
    tx: Prisma.TransactionClient,
    negotiationId: string,
    amount: Prisma.Decimal | number,
  ): Promise<PaymentConfirmationResult> {
    const { negotiation, justCompleted } = await this.negotiationsRepository.registerRecoveryTx(
      tx,
      negotiationId,
      Number(amount),
    );
    if (justCompleted) {
      await completeCoveredInstallmentsTx(tx, negotiationId);
    }
    return { justCompleted, negotiation };
  }

  // Inverso do acima — roda na MESMA transação quando um pagamento CONFIRMED é
  // estornado (status=REFUNDED). Não reverte parcelas/títulos (ver
  // NegotiationsRepository.reverseRecoveryTx) — só o saldo da negociação; a
  // comissão é revertida fora da transação (best-effort, ver fireRefundReversal).
  private async reverseNegotiationRecoveryTx(
    tx: Prisma.TransactionClient,
    negotiationId: string,
    amount: Prisma.Decimal | number,
  ): Promise<{ negotiationId: string; amountRecovered: number }> {
    const { negotiation } = await this.negotiationsRepository.reverseRecoveryTx(tx, negotiationId, Number(amount));
    return { negotiationId, amountRecovered: Number(negotiation.amountRecovered) };
  }

  findById(id: string) {
    return this.prisma.charge.findUnique({
      where: { id },
      include: { attempts: { orderBy: { attemptedAt: 'asc' } } },
    });
  }

  // Usado pelo webhook da Asaas — o evento só carrega o id da Asaas (payment.id),
  // não o id interno da nossa Charge.
  findByExternalChargeId(externalChargeId: string) {
    return this.prisma.charge.findFirst({ where: { externalChargeId } });
  }

  // PayPal (Orders) precisa da Charge já criada (pra ter um id de embutir no
  // return_url) antes de poder criar a order — diferente de Asaas/Cielo, que
  // recebem o resultado do gateway antes de persistir. Só grava o id/link
  // devolvidos pelo gateway, sem tocar em status/eventos (nada aconteceu ainda do
  // ponto de vista do domínio, o cliente ainda não iniciou o pagamento).
  setCheckoutInfo(chargeId: string, input: { externalChargeId: string; checkoutUrl: string }) {
    return this.prisma.charge.update({
      where: { id: chargeId },
      data: { externalChargeId: input.externalChargeId, checkoutUrl: input.checkoutUrl },
    });
  }

  // PayPal (Subscriptions/parcelado): as N Charges de cada ciclo já foram criadas
  // antes (a primeira precisa existir pro return_url) — depois de criar a assinatura
  // de verdade, grava o subscriptionId em TODAS (é como o webhook encontra "a
  // próxima parcela pendente dessa assinatura" mais tarde) e o link de aprovação só
  // na primeira, que é a única acionável agora — as demais são cobradas automaticamente.
  async linkSubscriptionCharges(
    chargeIds: string[],
    input: { subscriptionId: string; checkoutUrl: string },
  ) {
    await this.prisma.charge.updateMany({
      where: { id: { in: chargeIds } },
      data: { externalChargeId: input.subscriptionId },
    });
    return this.prisma.charge.update({
      where: { id: chargeIds[0] },
      data: { checkoutUrl: input.checkoutUrl },
    });
  }

  // Usado pelo webhook do PayPal: acha a próxima parcela ainda não paga dessa
  // assinatura (a mais antiga por vencimento) pra marcar como CONFIRMED.
  findNextPendingBySubscriptionId(subscriptionId: string) {
    return this.prisma.charge.findFirst({
      where: { externalChargeId: subscriptionId, gateway: 'PAYPAL', status: 'PENDING' },
      orderBy: { dueDate: 'asc' },
    });
  }

  // Usado pelo webhook do PayPal pra marcar TODAS as parcelas restantes de uma
  // assinatura cancelada/suspensa — uma assinatura cancelada não vai mais gerar
  // pagamento nenhum, então as parcelas futuras nunca serão cobradas.
  findAllPendingBySubscriptionId(subscriptionId: string) {
    return this.prisma.charge.findMany({
      where: { externalChargeId: subscriptionId, gateway: 'PAYPAL', status: 'PENDING' },
      orderBy: { dueDate: 'asc' },
    });
  }

  // Usado pelo checkout público (uma cobrança = um link) — precisa do nome do
  // cliente pra exibir na página, sem depender de uma consulta separada por negociação.
  // Link público de checkout precisa do cliente (blacklist) E da negociação
  // (aprovação de desconto) — as duas travas valem no momento de GERAR o link,
  // não só no de criar a cobrança: o cliente pode ter entrado na blacklist ou o
  // desconto ter voltado a PENDING depois que a Charge já existia.
  findByIdWithPaymentContext(id: string) {
    return this.prisma.charge.findUnique({
      where: { id },
      include: { payment: { include: { customer: true, negotiation: true } } },
    });
  }

  findByIdWithCustomer(id: string) {
    return this.prisma.charge.findUnique({
      where: { id },
      include: { payment: { include: { customer: true } } },
    });
  }

  linkToPlan(chargeId: string, negotiationChargePlanId: string) {
    return this.prisma.charge.update({
      where: { id: chargeId },
      data: { negotiationChargePlanId },
    });
  }

  findActiveByIdempotencyKey(idempotencyKey: string) {
    return this.prisma.charge.findFirst({
      where: {
        idempotencyKey,
        status: { notIn: IDEMPOTENCY_ALLOWS_NEW_CHARGE_STATUSES },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  // Variante pro caso de LOTE (Cielo recorrente / PayPal Subscription / manual
  // parcelado): cada Charge do lote tem seu PRÓPRIO idempotencyKey único
  // (`${batchKey}:${índice}`, ver generateManualCharge/CreateCieloRecurring.../
  // CreatePaypalSubscription...) — permite um índice @unique de verdade na
  // coluna sem colidir entre as N Charges do mesmo lote. `startsWith` no
  // batchKey (hash sha256 de tamanho fixo, sem risco de colisão de prefixo)
  // localiza o lote inteiro já gerado, pra reexibir em vez de criar um segundo
  // lote duplicado (double-clique, retry de rede).
  findAllActiveByBatchKey(batchKey: string) {
    return this.prisma.charge.findMany({
      where: {
        idempotencyKey: { startsWith: `${batchKey}:` },
        status: { notIn: IDEMPOTENCY_ALLOWS_NEW_CHARGE_STATUSES },
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  applyStatusFromGateway(chargeId: string, status: ChargeStatus, rawPayload: Prisma.InputJsonValue) {
    return this.prisma
      .$transaction((tx) => this.applyStatusFromGatewayTx(tx, chargeId, status, rawPayload))
      .then(({ charge, refundReversal, ...result }) => {
        this.fireCompletionSideEffects(result);
        this.fireRefundReversalSideEffects(refundReversal);
        return charge;
      });
  }

  // Usado quando uma Charge PENDING (ainda sem externalChargeId, criada de antemão
  // pelo operador — ex.: opção de cartão Cielo aguardando o cliente preencher o
  // cartão) é finalmente resolvida pelo gateway. Grava o externalChargeId e aplica a
  // cascata de status (Payment/PaymentEvent) na mesma transação.
  resolveWithGatewayResult(
    chargeId: string,
    input: { externalChargeId: string; status: ChargeStatus; raw: Prisma.InputJsonValue },
  ) {
    return this.prisma
      .$transaction(async (tx) => {
        await tx.charge.update({
          where: { id: chargeId },
          data: { externalChargeId: input.externalChargeId },
        });
        return this.applyStatusFromGatewayTx(tx, chargeId, input.status, input.raw);
      })
      .then(({ charge, refundReversal, ...result }) => {
        this.fireCompletionSideEffects(result);
        this.fireRefundReversalSideEffects(refundReversal);
        return charge;
      });
  }

  private async applyStatusFromGatewayTx(
    tx: Prisma.TransactionClient,
    chargeId: string,
    status: ChargeStatus,
    rawPayload: Prisma.InputJsonValue,
  ): Promise<{ charge: any; refundReversal?: RefundReversalResult } & PaymentConfirmationResult> {
    // Status ANTERIOR à atualização — decide se um REFUNDED tem algo pra
    // reverter (só faz sentido se essa Charge estava CONFIRMED antes).
    const previous = await tx.charge.findUniqueOrThrow({ where: { id: chargeId } });
    const charge = await tx.charge.update({ where: { id: chargeId }, data: { status } });

    const events: PaymentEventType[] = ['WEBHOOK_RECEIVED'];
    let confirmationResult: PaymentConfirmationResult = { justCompleted: false };
    let refundReversal: RefundReversalResult | undefined;

    if (status === 'CONFIRMED') {
      const payment = await tx.payment.findUniqueOrThrow({ where: { id: charge.paymentId } });
      if (payment.status !== 'CONFIRMED') {
        await tx.payment.update({
          where: { id: charge.paymentId },
          data: { status: 'CONFIRMED', paidAt: new Date() },
        });
        events.push('PAYMENT_CONFIRMED');
        confirmationResult = await this.registerNegotiationRecoveryTx(tx, payment.negotiationId, recoveryAmountBrl(payment));
      }
    } else if (TERMINAL_CHARGE_STATUSES.includes(status)) {
      const remainingActive = await tx.charge.count({
        where: {
          paymentId: charge.paymentId,
          id: { not: chargeId },
          status: { notIn: TERMINAL_CHARGE_STATUSES },
        },
      });
      if (remainingActive === 0) {
        const paymentStatus = status === 'REFUNDED' ? 'REFUNDED' : status === 'CANCELLED' ? 'CANCELLED' : 'FAILED';
        await tx.payment.update({ where: { id: charge.paymentId }, data: { status: paymentStatus } });
      }
      if (status === 'CANCELLED') events.push('CHARGE_CANCELLED');
      else if (status === 'REFUNDED') {
        events.push('PAYMENT_REFUNDED');
        // Sem isso, um pagamento estornado continuava contando como "recuperado"
        // na negociação (e o vendedor continuava recebendo comissão sobre
        // dinheiro devolvido ao cliente) — só reverte se essa Charge realmente
        // tinha sido CONFIRMED antes (refund de charge nunca confirmada não tem
        // nada pra reverter).
        if (previous.status === 'CONFIRMED') {
          const payment = await tx.payment.findUniqueOrThrow({ where: { id: charge.paymentId } });
          refundReversal = await this.reverseNegotiationRecoveryTx(tx, payment.negotiationId, recoveryAmountBrl(payment));
        }
      }
      else events.push('PAYMENT_ATTEMPT_FAILED');
    }

    await tx.paymentEvent.createMany({
      data: events.map((type) => ({ paymentId: charge.paymentId, chargeId, type, payload: rawPayload })),
    });

    return { charge, refundReversal, ...confirmationResult };
  }

  // Confirmação manual (botão "Confirmar recebimento" — cobrança gateway=MANUAL,
  // após comprovante validado). Não reusa applyStatusFromGateway: aqui não existe
  // rawPayload de gateway nenhum, e a transição só acontece PENDING → CONFIRMED.
  confirmManual(chargeId: string, confirmedByUserId: string) {
    return this.prisma
      .$transaction(async (tx) => {
        const charge = await tx.charge.update({ where: { id: chargeId }, data: { status: 'CONFIRMED' } });

        const payment = await tx.payment.findUniqueOrThrow({ where: { id: charge.paymentId } });
        let confirmationResult: PaymentConfirmationResult = { justCompleted: false };
        if (payment.status !== 'CONFIRMED') {
          await tx.payment.update({ where: { id: charge.paymentId }, data: { status: 'CONFIRMED', paidAt: new Date() } });
          confirmationResult = await this.registerNegotiationRecoveryTx(tx, payment.negotiationId, recoveryAmountBrl(payment));
        }

        await tx.paymentEvent.create({
          data: {
            paymentId: charge.paymentId,
            chargeId,
            type: 'PAYMENT_CONFIRMED',
            payload: { confirmedManuallyBy: confirmedByUserId, confirmedAt: new Date().toISOString() },
          },
        });

        return { charge, ...confirmationResult };
      })
      .then(({ charge, ...result }) => {
        this.fireCompletionSideEffects(result);
        return charge;
      });
  }

  // Cielo recorrente: depois que o 1º ciclo tokeniza o cartão com sucesso, grava o
  // mesmo cardToken nas cobranças PENDING restantes do mesmo plano — é assim que o
  // scheduler (ProcessCieloRecurringChargesUseCase) sabe que uma cobrança está
  // pronta pra ser recobrada automaticamente (sem token, é o 1º ciclo, ainda
  // aguardando o cliente preencher o cartão pelo link público).
  async linkCieloRecurringToken(
    negotiationChargePlanId: string,
    cardToken: string,
    excludeChargeId: string,
  ): Promise<void> {
    const siblings = await this.prisma.charge.findMany({
      where: { negotiationChargePlanId, gateway: 'CIELO', status: 'PENDING', id: { not: excludeChargeId } },
    });

    await Promise.all(
      siblings.map((sibling) =>
        this.prisma.charge.update({
          where: { id: sibling.id },
          data: { metadata: { ...(sibling.metadata as Record<string, unknown> | null), cardToken } },
        }),
      ),
    );
  }

  // Usado pelo scheduler diário: cobranças Cielo recorrentes cujo ciclo já venceu
  // e já têm um cardToken pronto (1º ciclo ainda depende do cliente preencher o
  // cartão pelo link público — nunca aparece aqui). Inclui o cliente porque a
  // recarga via token não tem link público nenhum pra buscar esse dado depois.
  async findDueCieloRecurringCharges(now: Date) {
    const dueCharges = await this.prisma.charge.findMany({
      where: {
        gateway: 'CIELO',
        status: 'PENDING',
        dueDate: { lte: now },
        negotiationChargePlanId: { not: null },
      },
      include: { payment: { include: { customer: true } } },
      orderBy: { dueDate: 'asc' },
    });

    return dueCharges.filter((charge) => Boolean((charge.metadata as { cardToken?: string } | null)?.cardToken));
  }

  // Cancelamento de uma cobrança recorrente Cielo cancela também os ciclos futuros
  // (ainda PENDING) do mesmo plano — diferente do PayPal, a Cielo não tem um
  // objeto de assinatura pra cancelar via API; a única forma de "parar" a
  // recorrência é impedir localmente que o scheduler tente esses ciclos.
  async cancelPendingByPlanId(negotiationChargePlanId: string, excludeChargeId: string): Promise<void> {
    const siblings = await this.prisma.charge.findMany({
      where: { negotiationChargePlanId, status: 'PENDING', id: { not: excludeChargeId } },
    });

    await this.prisma.$transaction(async (tx) => {
      for (const sibling of siblings) {
        await tx.charge.update({ where: { id: sibling.id }, data: { status: 'CANCELLED' } });
        await tx.paymentEvent.create({
          data: { paymentId: sibling.paymentId, chargeId: sibling.id, type: 'CHARGE_CANCELLED' },
        });
      }
    });
  }

  cancel(chargeId: string) {
    return this.prisma.$transaction(async (tx) => {
      const charge = await tx.charge.update({
        where: { id: chargeId },
        data: { status: 'CANCELLED' },
      });

      const remainingActive = await tx.charge.count({
        where: {
          paymentId: charge.paymentId,
          id: { not: chargeId },
          status: { notIn: TERMINAL_CHARGE_STATUSES },
        },
      });

      if (remainingActive === 0) {
        await tx.payment.update({ where: { id: charge.paymentId }, data: { status: 'CANCELLED' } });
      }

      await tx.paymentEvent.create({
        data: { paymentId: charge.paymentId, chargeId, type: 'CHARGE_CANCELLED' },
      });

      return charge;
    });
  }

  /**
   * Reserva uma tentativa de cartão pelo link público, se a cobrança ainda tiver
   * cota na janela (ver public-card-attempt-rules.ts, OBS-003). Devolve o id da
   * tentativa, ou null quando a cota acabou.
   *
   * Grava ANTES de contar, e não o contrário: com contar-depois-gravar, duas
   * requisições simultâneas podiam contar 9 e passar as duas. Assim, a k-ésima
   * gravação confirmada sempre vê ao menos k linhas — nunca passam mais que
   * `max`. Na disputa o erro é para o lado seguro (as duas podem recusar).
   * Quem estoura apaga a própria linha: tentativa recusada pelo limite não
   * ocupa cota nem enche a tabela.
   *
   * Não altera o status da cobrança (diferente de registerAttempt) — quem
   * decide isso é a resposta da Cielo, em resolveWithGatewayResult.
   */
  async reservePublicCardAttempt(
    chargeId: string,
    opts: { max: number; windowMs: number; inProgressCode: string },
  ): Promise<string | null> {
    const attemptNumber = (await this.prisma.paymentAttempt.count({ where: { chargeId } })) + 1;
    const attempt = await this.prisma.paymentAttempt.create({
      data: { chargeId, attemptNumber, status: 'ERROR', errorCode: opts.inProgressCode },
    });
    const recentes = await this.prisma.paymentAttempt.count({
      where: { chargeId, attemptedAt: { gte: new Date(Date.now() - opts.windowMs) } },
    });
    if (recentes > opts.max) {
      await this.prisma.paymentAttempt.delete({ where: { id: attempt.id } });
      return null;
    }
    return attempt.id;
  }

  // Nunca recebe dado de cartão: só o desfecho e uma mensagem já tratada.
  finishPublicCardAttempt(
    attemptId: string,
    input: { status: PaymentAttemptStatus; errorCode?: string | null; errorMessage?: string | null },
  ) {
    return this.prisma.paymentAttempt.update({
      where: { id: attemptId },
      data: {
        status: input.status,
        errorCode: input.errorCode ?? null,
        errorMessage: input.errorMessage ? input.errorMessage.slice(0, 300) : null,
      },
    });
  }

  registerAttempt(
    chargeId: string,
    input: {
      attemptStatus: PaymentAttemptStatus;
      errorCode?: string;
      errorMessage?: string;
      gatewayPayload?: Prisma.InputJsonValue;
    },
  ) {
    return this.prisma
      .$transaction(async (tx) => {
        const attemptNumber = (await tx.paymentAttempt.count({ where: { chargeId } })) + 1;

        const attempt = await tx.paymentAttempt.create({
          data: {
            chargeId,
            attemptNumber,
            status: input.attemptStatus,
            errorCode: input.errorCode,
            errorMessage: input.errorMessage,
            gatewayPayload: input.gatewayPayload,
          },
        });

        const newChargeStatus = chargeStatusForAttempt(input.attemptStatus);
        const charge = await tx.charge.update({
          where: { id: chargeId },
          data: { status: newChargeStatus },
        });

        const events: PaymentEventType[] = ['WEBHOOK_RECEIVED'];
        let confirmationResult: PaymentConfirmationResult = { justCompleted: false };

        if (newChargeStatus === 'CONFIRMED') {
          const payment = await tx.payment.findUniqueOrThrow({ where: { id: charge.paymentId } });
          if (payment.status !== 'CONFIRMED') {
            await tx.payment.update({
              where: { id: charge.paymentId },
              data: { status: 'CONFIRMED', paidAt: new Date() },
            });
            events.push('PAYMENT_CONFIRMED');
            confirmationResult = await this.registerNegotiationRecoveryTx(tx, payment.negotiationId, recoveryAmountBrl(payment));
          }
        } else if (newChargeStatus === 'FAILED') {
          const remainingActive = await tx.charge.count({
            where: {
              paymentId: charge.paymentId,
              id: { not: chargeId },
              status: { notIn: TERMINAL_CHARGE_STATUSES },
            },
          });
          if (remainingActive === 0) {
            await tx.payment.update({ where: { id: charge.paymentId }, data: { status: 'FAILED' } });
          }
          events.push('PAYMENT_ATTEMPT_FAILED');
        }

        await tx.paymentEvent.createMany({
          data: events.map((type) => ({ paymentId: charge.paymentId, chargeId, type })),
        });

        return { charge, attempt, ...confirmationResult };
      })
      .then(({ charge, attempt, ...result }) => {
        this.fireCompletionSideEffects(result);
        return { charge, attempt };
      });
  }
}
