import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { ChargeMethod, PaymentEventType, PaymentGateway, Prisma } from '@prisma/client';

interface CreatePaymentWithChargeInput {
  customerId: string;
  negotiationId: string;
  totalAmount: number;
  currency?: string;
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

  async findMany(where: Prisma.PaymentWhereInput, opts: { skip: number; take: number }) {
    const [data, total] = await Promise.all([
      this.prisma.payment.findMany({ where, skip: opts.skip, take: opts.take, orderBy: { createdAt: 'desc' } }),
      this.prisma.payment.count({ where }),
    ]);
    return { data, total };
  }
}
