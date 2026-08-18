import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { RECEIPT_STATUS_TO_PRISMA } from '../domain/receipts.entity';

@Injectable()
export class ReceiptsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(negotiationId?: string, status?: string, page = 1, limit = 25) {
    const where: any = { deletedAt: null };
    if (negotiationId) where.negotiationId = negotiationId;
    if (status) where.status = RECEIPT_STATUS_TO_PRISMA[status] ?? status;
    const skip = (page - 1) * limit;
    const [data, total] = await Promise.all([
      (this.prisma.receipt as any).findMany({ where, orderBy: { uploadedAt: 'desc' }, skip, take: limit }),
      (this.prisma.receipt as any).count({ where }),
    ]);
    return { data, total };
  }

  findById(id: string) {
    return this.prisma.receipt.findUnique({ where: { id } });
  }

  // Dono da negociação, para escopar a listagem por negotiationId ao OPERATOR
  // que a criou. Consulta direta ao Prisma em vez de injetar NegotiationsRepository:
  // NegotiationsModule já importa ReceiptsModule, e o caminho inverso fecharia um
  // ciclo de módulos. É um único campo, não vale um forwardRef.
  async findNegotiationOwnerId(negotiationId: string): Promise<string | null> {
    const negotiation = await this.prisma.negotiation.findFirst({
      where: { id: negotiationId, deletedAt: null },
      select: { createdById: true },
    });
    return negotiation?.createdById ?? null;
  }

  // Só conta comprovantes VALIDATED (revisados por ADMIN/DEV/MANAGER) — um
  // comprovante PENDING (ainda não revisado) ou REJECTED não comprova nada.
  countValidatedByNegotiation(negotiationId: string): Promise<number> {
    return (this.prisma.receipt as any).count({ where: { negotiationId, status: 'VALIDATED', deletedAt: null } });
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
