import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';

@Injectable()
export class FinancialTitlesRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(data: {
    customerId: string;
    description?: string;
    costCenter?: string;
    unit?: string;
    paymentMethod?: string;
    totalInstallments: number;
    totalAmount?: number;
    installments: { sequenceNumber: number; dueDate: Date; amount: number }[];
  }) {
    const { installments, ...titleData } = data;
    return this.prisma.financialTitle.create({
      data: {
        ...titleData,
        installments: { create: installments },
      },
      include: { installments: { orderBy: { sequenceNumber: 'asc' } } },
    });
  }

  findById(id: string) {
    return this.prisma.financialTitle.findFirst({
      where: { id, deletedAt: null },
      include: { installments: { orderBy: { sequenceNumber: 'asc' } } },
    });
  }

  findByCustomer(customerId: string) {
    return this.prisma.financialTitle.findMany({
      where: { customerId, deletedAt: null },
      include: { installments: { orderBy: { sequenceNumber: 'asc' } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  findInstallmentsByTitle(financialTitleId: string) {
    return this.prisma.installment.findMany({
      where: { financialTitleId, deletedAt: null },
      orderBy: { sequenceNumber: 'asc' },
    });
  }
}
