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
    installments: {
      sequenceNumber: number;
      dueDate: Date;
      amount: number;
      status?: 'PENDING' | 'OVERDUE' | 'PAID';
      paidAmount?: number;
    }[];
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

  findByIdIncludingDeleted(id: string) {
    return this.prisma.financialTitle.findFirst({
      where: { id },
      include: { installments: { orderBy: { sequenceNumber: 'asc' } } },
    });
  }

  findAllDiscarded(customerId?: string) {
    const where: { deletedAt: { not: null }; customerId?: string } = { deletedAt: { not: null } };
    if (customerId) where.customerId = customerId;
    return this.prisma.financialTitle.findMany({
      where,
      include: { installments: { orderBy: { sequenceNumber: 'asc' } } },
      orderBy: { deletedAt: 'desc' },
    });
  }

  async update(
    id: string,
    data: {
      description?: string;
      installments?: { id: string; dueDate?: Date; amount?: number }[];
    },
  ) {
    return this.prisma.$transaction(async (tx) => {
      if (data.description !== undefined) {
        await tx.financialTitle.update({ where: { id }, data: { description: data.description } });
      }

      for (const installment of data.installments ?? []) {
        await tx.installment.update({
          where: { id: installment.id },
          data: {
            ...(installment.dueDate ? { dueDate: installment.dueDate } : {}),
            ...(installment.amount != null ? { amount: installment.amount } : {}),
          },
        });
      }

      const installments = await tx.installment.findMany({
        where: { financialTitleId: id, deletedAt: null },
      });
      const totalAmount = installments.reduce((sum, i) => sum + Number(i.amount), 0);
      await tx.financialTitle.update({ where: { id }, data: { totalAmount } });

      return tx.financialTitle.findFirst({
        where: { id },
        include: { installments: { orderBy: { sequenceNumber: 'asc' } } },
      });
    });
  }

  softDelete(id: string) {
    return this.prisma.financialTitle.update({ where: { id }, data: { deletedAt: new Date() } });
  }

  restore(id: string) {
    return this.prisma.financialTitle.update({ where: { id }, data: { deletedAt: null } });
  }

  findByCustomer(customerId: string) {
    return this.prisma.financialTitle.findMany({
      where: { customerId, deletedAt: null },
      include: {
        installments: {
          orderBy: { sequenceNumber: 'asc' },
          // Negociação ativa que cobre a parcela: decide se o rótulo é
          // "Renegociado" ou "Pagamento em análise" (toInstallmentResponse).
          include: {
            negotiationCoverage: {
              where: { negotiation: { deletedAt: null, status: { in: ['PENDING', 'IN_PROGRESS', 'AGREED'] } } },
              select: {
                negotiation: {
                  select: {
                    plannedInstallments: true,
                    chargePlans: { select: { isDownPayment: true, status: true, installments: true } },
                  },
                },
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  findInstallmentsByTitle(financialTitleId: string) {
    return this.prisma.installment.findMany({
      where: { financialTitleId, deletedAt: null },
      orderBy: { sequenceNumber: 'asc' },
    });
  }

  // Usado na criação de negociação — precisa saber a quem (customerId, via
  // financialTitle) e a que status cada parcela selecionada pertence, para validar
  // antes de vincular (ver CreateNegotiationsUseCase).
  findInstallmentsByIds(ids: string[]) {
    return this.prisma.installment.findMany({
      where: { id: { in: ids }, deletedAt: null },
      include: { financialTitle: { select: { customerId: true, paymentMethod: true } } },
    });
  }

  addInstallments(
    financialTitleId: string,
    installments: {
      sequenceNumber: number;
      dueDate: Date;
      amount: number;
      status: 'PENDING' | 'OVERDUE' | 'PAID';
      paidAmount?: number;
    }[],
  ) {
    return this.prisma.installment.createManyAndReturn({
      data: installments.map((installment) => ({ ...installment, financialTitleId })),
    });
  }

  markWrittenOff(financialTitleId: string) {
    return this.prisma.financialTitle.update({
      where: { id: financialTitleId },
      data: { isWrittenOff: true },
    });
  }
}
