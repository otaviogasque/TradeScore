import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { RECEIPT_STATUS_TO_PRISMA } from '../domain/receipts.entity';

@Injectable()
export class ReceiptsRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAll(negotiationId?: string, status?: string) {
    const where: any = { deletedAt: null };
    if (negotiationId) where.negotiationId = negotiationId;
    if (status) where.status = RECEIPT_STATUS_TO_PRISMA[status] ?? status;
    return (this.prisma.receipt as any).findMany({ where, orderBy: { uploadedAt: 'desc' } });
  }

  findById(id: string) {
    return this.prisma.receipt.findUnique({ where: { id } });
  }

  create(data: any) {
    return this.prisma.receipt.create({ data });
  }

  updateStatus(id: string, status: string) {
    return this.prisma.receipt.update({ where: { id }, data: { status: status as any } });
  }

  softDelete(id: string) {
    return (this.prisma.receipt as any).update({ where: { id }, data: { deletedAt: new Date() } });
  }
}
