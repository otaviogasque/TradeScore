import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { PAYMENT_STATUS_TO_PRISMA } from '../domain/payments.entity';

@Injectable()
export class PaymentsRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAll(debtorId?: string, negotiationId?: string, status?: string) {
    const where: any = {};
    if (debtorId) where.debtorId = debtorId;
    if (negotiationId) where.negotiationId = negotiationId;
    if (status) where.status = PAYMENT_STATUS_TO_PRISMA[status] ?? status;
    return this.prisma.paymentLink.findMany({ where, orderBy: { createdAt: 'desc' } });
  }

  findById(id: string) {
    return this.prisma.paymentLink.findUnique({ where: { id } });
  }

  create(data: any) {
    return this.prisma.paymentLink.create({ data });
  }

  update(id: string, data: any) {
    return this.prisma.paymentLink.update({ where: { id }, data });
  }
}
