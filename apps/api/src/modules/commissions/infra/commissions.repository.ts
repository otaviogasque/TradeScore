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
      include: { createdBy: { select: { id: true, name: true } } },
    });
  }

  findRate(userId: string) {
    return this.prisma.commissionRate.findUnique({ where: { userId } });
  }

  findAllRates() {
    return this.prisma.commissionRate.findMany();
  }

  upsertRate(userId: string, rate: number) {
    return this.prisma.commissionRate.upsert({
      where: { userId },
      update: { rate },
      create: { userId, rate },
    });
  }

  createCommission(data: { negotiationId: string; userId: string; amount: number; rate: number }) {
    return this.prisma.commission.upsert({
      where: { negotiationId: data.negotiationId },
      update: { amount: data.amount, rate: data.rate },
      create: data,
    });
  }
}
