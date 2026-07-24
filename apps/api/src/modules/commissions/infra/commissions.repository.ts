import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';

@Injectable()
export class CommissionsRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAllNegotiationsSettled(startDate?: string, endDate?: string, userId?: string) {
    const where: any = {
      status: { in: ['AGREED', 'COMPLETED'] },
      deletedAt: null,
    };
    if (startDate) where.updatedAt = { ...where.updatedAt, gte: new Date(startDate) };
    if (endDate) where.updatedAt = { ...where.updatedAt, lte: new Date(endDate) };
    if (userId) where.createdById = userId;
    return this.prisma.negotiation.findMany({
      where,
      include: {
        // commissionRate: usado para recalcular a comissão PENDENTE com a taxa
        // atual do usuário (a comissão já paga usa o snapshot em Commission).
        createdBy: { select: { id: true, name: true, commissionRate: true } },
      },
    });
  }

  // Comissões já registradas (snapshot no fechamento) das negociações informadas.
  findCommissionsByNegotiationIds(negotiationIds: string[]) {
    if (negotiationIds.length === 0) return Promise.resolve([]);
    return this.prisma.commission.findMany({ where: { negotiationId: { in: negotiationIds } } });
  }

  findByNegotiationId(negotiationId: string) {
    return this.prisma.commission.findUnique({ where: { negotiationId } });
  }

  findAllRules() {
    return this.prisma.commissionRule.findMany({ orderBy: { paymentMethod: 'asc' } });
  }

  findRuleByPaymentMethod(paymentMethod: string) {
    return this.prisma.commissionRule.findUnique({ where: { paymentMethod } });
  }

  upsertRule(paymentMethod: string, percentage: number) {
    return this.prisma.commissionRule.upsert({
      where: { paymentMethod },
      update: { percentage },
      create: { paymentMethod, percentage },
    });
  }

  deleteRule(paymentMethod: string) {
    return this.prisma.commissionRule.delete({ where: { paymentMethod } });
  }

  createCommission(data: {
    negotiationId: string;
    userId: string;
    paymentMethod: string;
    amount: number;
    rate: number;
  }) {
    return this.prisma.commission.upsert({
      where: { negotiationId: data.negotiationId },
      update: { amount: data.amount, rate: data.rate, paymentMethod: data.paymentMethod },
      create: data,
    });
  }
}
