import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';

@Injectable()
export class ReportsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async getSummary() {
    const [totalCustomers, totalNegotiations, totalPayments, amountAgg] = await Promise.all([
      this.prisma.customer.count(),
      this.prisma.negotiation.count(),
      this.prisma.paymentLink.count({ where: { status: 'PAID' } }),
      this.prisma.negotiation.aggregate({ _sum: { amountRecovered: true, proposedAmount: true } }),
    ]);

    return {
      totalCustomers,
      totalNegotiations,
      totalPayments,
      amountRecovered: amountAgg._sum.amountRecovered,
      totalProposed: amountAgg._sum.proposedAmount,
    };
  }

  async getFinancialTitlesByStatus() {
    const grouped = await this.prisma.financialTitle.groupBy({
      by: ['status'],
      _count: { _all: true },
    });
    return grouped.map((g) => ({ status: g.status, count: g._count._all }));
  }

  async getNegotiationsByStatus() {
    const grouped = await this.prisma.negotiation.groupBy({
      by: ['status'],
      _count: { _all: true },
      _sum: { proposedAmount: true, amountRecovered: true },
    });
    return grouped.map((g) => ({
      status: g.status,
      count: g._count._all,
      proposedAmount: g._sum.proposedAmount,
      amountRecovered: g._sum.amountRecovered,
    }));
  }

  async getNegotiationsByPeriod(startDate: Date, endDate: Date) {
    return this.prisma.negotiation.findMany({
      where: { createdAt: { gte: startDate, lte: endDate } },
      select: {
        id: true,
        status: true,
        proposedAmount: true,
        amountRecovered: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  create(data: { type: string; generatedBy: string; period?: string; data: any }) {
    return (this.prisma as any).report.create({ data });
  }

  findAll() {
    return (this.prisma as any).report.findMany({ orderBy: { createdAt: 'desc' } });
  }

  findById(id: string) {
    return (this.prisma as any).report.findUnique({ where: { id } });
  }
}
