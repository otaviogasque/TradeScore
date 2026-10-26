import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { ChargeMethod, PaymentEventType, PaymentGateway, Prisma } from '@prisma/client';

interface CreatePaymentWithChargeInput {
  customerId: string;
  negotiationId: string;
  totalAmount: number;
  currency?: string;
  /** Equivalente em R$ quando currency != BRL — ver Payment.totalAmountBrl. */
  totalAmountBrl?: number;
  gateway?: PaymentGateway;
  charge: {
    method: ChargeMethod;
    amount: number;
    dueDate: Date;
    gateway?: PaymentGateway;
    externalChargeId?: string;
    pixCopyPaste?: string;
    pixQrCode?: string;
    boletoUrl?: string;
    checkoutUrl?: string;
    metadata?: Prisma.InputJsonValue;
    idempotencyKey?: string;
  };
  chargeEvents: PaymentEventType[];
}

interface CreatePaymentWithChargesInput {
  customerId: string;
  negotiationId: string;
  totalAmount: number;
  currency?: string;
  /** Equivalente em R$ quando currency != BRL — ver Payment.totalAmountBrl. */
  totalAmountBrl?: number;
  gateway?: PaymentGateway;
  charges: Array<{
    method: ChargeMethod;
    amount: number;
    dueDate: Date;
    gateway?: PaymentGateway;
    externalChargeId?: string;
    boletoUrl?: string;
    checkoutUrl?: string;
    metadata?: Prisma.InputJsonValue;
    negotiationChargePlanId: string;
    idempotencyKey?: string;
  }>;
}

@Injectable()
export class PaymentsRepository {
  constructor(private readonly prisma: PrismaService) {}

  createWithCharge(input: CreatePaymentWithChargeInput) {
    return this.prisma.$transaction(async (tx) => {
      const payment = await tx.payment.create({
        data: {
          customerId: input.customerId,
          negotiationId: input.negotiationId,
          totalAmount: input.totalAmount,
          currency: input.currency,
          totalAmountBrl: input.totalAmountBrl,
          gateway: input.gateway,
        },
      });

      const charge = await tx.charge.create({
        data: { paymentId: payment.id, ...input.charge },
      });

      if (input.chargeEvents.length > 0) {
        await tx.paymentEvent.createMany({
          data: input.chargeEvents.map((type) => ({ paymentId: payment.id, chargeId: charge.id, type })),
        });
      }

      return { payment, charge };
    });
  }

  createWithCharges(input: CreatePaymentWithChargesInput) {
    return this.prisma.$transaction(async (tx) => {
      const payment = await tx.payment.create({
        data: {
          customerId: input.customerId,
          negotiationId: input.negotiationId,
          totalAmount: input.totalAmount,
          currency: input.currency,
          totalAmountBrl: input.totalAmountBrl,
          gateway: input.gateway,
        },
      });

      const charges = [];
      for (const chargeInput of input.charges) {
        const charge = await tx.charge.create({
          data: { paymentId: payment.id, ...chargeInput },
        });

        const events: PaymentEventType[] = ['CHARGE_CREATED'];
        if (chargeInput.boletoUrl) events.push('BOLETO_GENERATED');

        await tx.paymentEvent.createMany({
          data: events.map((type) => ({ paymentId: payment.id, chargeId: charge.id, type })),
        });

        charges.push(charge);
      }

      return { payment, charges };
    });
  }

  findWithHistory(id: string) {
    return this.prisma.payment.findUnique({
      where: { id },
      include: {
        charges: {
          include: { attempts: { orderBy: { attemptedAt: 'asc' } } },
          orderBy: { createdAt: 'asc' },
        },
        events: { orderBy: { occurredAt: 'asc' } },
      },
    });
  }

  // Mesmo include de findWithHistory (charges+attempts), mas pra TODOS os
  // Payments de um cliente numa única consulta — usada por
  // GetCustomerPaymentsOverviewUseCase pra substituir o padrão de 1 chamada
  // por negociação + 1 chamada por Payment (N+1) que a tela de Links de
  // Pagamento fazia. Sem `events`: quem consome isso só usa `.charges`.
  findManyWithHistoryByCustomerId(customerId: string) {
    return this.prisma.payment.findMany({
      where: { customerId },
      include: {
        charges: {
          include: { attempts: { orderBy: { attemptedAt: 'asc' } } },
          orderBy: { createdAt: 'asc' },
        },
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  async findMany(where: Prisma.PaymentWhereInput, opts: { skip: number; take: number }) {
    const [data, total] = await Promise.all([
      this.prisma.payment.findMany({ where, skip: opts.skip, take: opts.take, orderBy: { createdAt: 'desc' } }),
      this.prisma.payment.count({ where }),
    ]);
    return { data, total };
  }
}
