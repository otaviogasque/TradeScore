import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { ChargeStatus, PaymentAttemptStatus, PaymentEventType, Prisma } from '@prisma/client';
import { chargeStatusForAttempt } from '../domain/charge-rules';

const TERMINAL_CHARGE_STATUSES: ChargeStatus[] = ['CONFIRMED', 'CANCELLED', 'FAILED', 'REFUNDED', 'EXPIRED'];
const IDEMPOTENCY_ALLOWS_NEW_CHARGE_STATUSES: ChargeStatus[] = ['CANCELLED', 'EXPIRED', 'FAILED'];

@Injectable()
export class ChargesRepository {
  constructor(private readonly prisma: PrismaService) {}

  findById(id: string) {
    return this.prisma.charge.findUnique({
      where: { id },
      include: { attempts: { orderBy: { attemptedAt: 'asc' } } },
    });
  }

  // Usado pelo checkout público (uma cobrança = um link) — precisa do nome do
  // cliente pra exibir na página, sem depender de uma consulta separada por negociação.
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

  applyStatusFromGateway(chargeId: string, status: ChargeStatus, rawPayload: Prisma.InputJsonValue) {
    return this.prisma.$transaction((tx) => this.applyStatusFromGatewayTx(tx, chargeId, status, rawPayload));
  }

  // Usado quando uma Charge PENDING (ainda sem externalChargeId, criada de antemão
  // pelo operador — ex.: opção de cartão Cielo aguardando o cliente preencher o
  // cartão) é finalmente resolvida pelo gateway. Grava o externalChargeId e aplica a
  // cascata de status (Payment/PaymentEvent) na mesma transação.
  resolveWithGatewayResult(
    chargeId: string,
    input: { externalChargeId: string; status: ChargeStatus; raw: Prisma.InputJsonValue },
  ) {
    return this.prisma.$transaction(async (tx) => {
      await tx.charge.update({
        where: { id: chargeId },
        data: { externalChargeId: input.externalChargeId },
      });
      return this.applyStatusFromGatewayTx(tx, chargeId, input.status, input.raw);
    });
  }

  private async applyStatusFromGatewayTx(
    tx: Prisma.TransactionClient,
    chargeId: string,
    status: ChargeStatus,
    rawPayload: Prisma.InputJsonValue,
  ) {
    const charge = await tx.charge.update({ where: { id: chargeId }, data: { status } });

    const events: PaymentEventType[] = ['WEBHOOK_RECEIVED'];

    if (status === 'CONFIRMED') {
      const payment = await tx.payment.findUniqueOrThrow({ where: { id: charge.paymentId } });
      if (payment.status !== 'CONFIRMED') {
        await tx.payment.update({
          where: { id: charge.paymentId },
          data: { status: 'CONFIRMED', paidAt: new Date() },
        });
        events.push('PAYMENT_CONFIRMED');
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
      else if (status === 'REFUNDED') events.push('PAYMENT_REFUNDED');
      else events.push('PAYMENT_ATTEMPT_FAILED');
    }

    await tx.paymentEvent.createMany({
      data: events.map((type) => ({ paymentId: charge.paymentId, chargeId, type, payload: rawPayload })),
    });

    return charge;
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

  registerAttempt(
    chargeId: string,
    input: {
      attemptStatus: PaymentAttemptStatus;
      errorCode?: string;
      errorMessage?: string;
      gatewayPayload?: Prisma.InputJsonValue;
    },
  ) {
    return this.prisma.$transaction(async (tx) => {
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

      if (newChargeStatus === 'CONFIRMED') {
        await tx.payment.update({
          where: { id: charge.paymentId },
          data: { status: 'CONFIRMED', paidAt: new Date() },
        });
        events.push('PAYMENT_CONFIRMED');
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

      return { charge, attempt };
    });
  }
}
