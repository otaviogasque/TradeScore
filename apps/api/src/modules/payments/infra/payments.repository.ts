import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { PAYMENT_STATUS_TO_PRISMA } from '../domain/payments.entity';

@Injectable()
export class PaymentsRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAll(customerId?: string, negotiationId?: string, status?: string, createdById?: string) {
    const where: any = { deletedAt: null };
    if (customerId) where.negotiation = { customerId };
    if (negotiationId) where.negotiationId = negotiationId;
    if (status) where.status = PAYMENT_STATUS_TO_PRISMA[status] ?? status;
    if (createdById) where.negotiation = { createdById };
    return (this.prisma.paymentLink as any).findMany({ where, orderBy: { createdAt: 'desc' } });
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

  softDelete(id: string) {
    return (this.prisma.paymentLink as any).update({ where: { id }, data: { deletedAt: new Date() } });
  }
}
