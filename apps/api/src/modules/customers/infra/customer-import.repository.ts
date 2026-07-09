import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';

interface ImportInstallment {
  sequenceNumber: number;
  dueDate: Date;
  amount: number;
  status: 'PENDING' | 'PAID';
  paidAmount?: number;
  paidAt?: Date;
}

interface ImportCustomerData {
  name: string;
  cpfCnpj: string;
  email?: string;
  phone?: string;
  ddi?: string;
  address?: string;
  city?: string;
  state?: string;
  zipCode?: string;
  country?: string;
  profession?: string;
  tag?: string;
  seller?: string;
  notes?: string;
  createdById: string;
  financialTitle?: {
    description?: string;
    paymentMethod?: string;
    totalInstallments: number;
    totalAmount?: number;
    installments: ImportInstallment[];
  };
}

@Injectable()
export class CustomerImportRepository {
  constructor(private readonly prisma: PrismaService) {}

  createCustomerWithFinancialTitle(input: ImportCustomerData) {
    const { financialTitle, ...customerData } = input;
    return this.prisma.$transaction(async (tx) => {
      const customer = await tx.customer.create({ data: customerData });
      if (financialTitle && financialTitle.installments.length > 0) {
        await tx.financialTitle.create({
          data: {
            customerId: customer.id,
            description: financialTitle.description,
            paymentMethod: financialTitle.paymentMethod,
            totalInstallments: financialTitle.totalInstallments,
            totalAmount: financialTitle.totalAmount,
            installments: { create: financialTitle.installments },
          },
        });
      }
      return customer;
    });
  }
}
