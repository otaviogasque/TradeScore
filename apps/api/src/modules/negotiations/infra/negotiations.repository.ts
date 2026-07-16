import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { NEGOTIATION_STATUS_TO_PRISMA } from '../domain/negotiations.entity';

@Injectable()
export class NegotiationsRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAll(customerId?: string, status?: string, createdById?: string, includeArchived = false) {
    const where: any = { deletedAt: null };
    if (!includeArchived) where.archivedAt = null;
    if (customerId) where.customerId = customerId;
    if (status) where.status = NEGOTIATION_STATUS_TO_PRISMA[status] ?? status;
    if (createdById) where.createdById = createdById;
    return this.prisma.negotiation.findMany({
      where,
      include: {
        createdBy: { select: { id: true, name: true } },
        paymentPlan: { orderBy: { sequenceNumber: 'asc' } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  // Usada pelo dashboard: cobre tanto a contagem de negociações ativas quanto
  // a soma de valores recuperados nos últimos meses (ver GetDashboardStatsUseCase)
  // com uma única query, sem paginar nem trazer negociações irrelevantes.
  findForStats(createdById?: string, recoveredSince?: Date) {
    const customerFilter = createdById ? { customer: { createdById } } : {};
    return this.prisma.negotiation.findMany({
      where: {
        deletedAt: null,
        ...customerFilter,
        OR: [
          { status: { in: ['IN_PROGRESS', 'AGREED'] } },
          { amountRecovered: { not: null }, updatedAt: { gte: recoveredSince } },
        ],
      },
      select: { status: true, amountRecovered: true, updatedAt: true },
    });
  }

  findActiveByCustomer(customerId: string) {
    const where: any = {
      customerId,
      deletedAt: null,
      status: { notIn: ['CANCELLED', 'COMPLETED'] },
    };
    return this.prisma.negotiation.findFirst({
      where,
      include: { createdBy: { select: { id: true, name: true } } },
    });
  }

  findById(id: string) {
    return this.prisma.negotiation.findFirst({
      where: { id, deletedAt: null },
      include: { createdBy: { select: { id: true, name: true } }, customer: true },
    });
  }

  // Só para o fluxo de restaurar — precisa encontrar a negociação MESMO já
  // descartada (findById normal filtra deletedAt: null e nunca a encontraria).
  findByIdIncludingDeleted(id: string) {
    return this.prisma.negotiation.findFirst({
      where: { id },
      include: { createdBy: { select: { id: true, name: true } }, customer: true },
    });
  }

  findAllDiscarded(customerId?: string) {
    const where: any = { deletedAt: { not: null } };
    if (customerId) where.customerId = customerId;
    return this.prisma.negotiation.findMany({
      where,
      include: { createdBy: { select: { id: true, name: true } } },
      orderBy: { deletedAt: 'desc' },
    });
  }

  softDelete(id: string) {
    return this.prisma.negotiation.update({ where: { id }, data: { deletedAt: new Date() } });
  }

  archive(id: string) {
    return this.prisma.negotiation.update({
      where: { id },
      data: { archivedAt: new Date() },
      include: { createdBy: { select: { id: true, name: true } } },
    });
  }

  restore(id: string) {
    return this.prisma.negotiation.update({ where: { id }, data: { deletedAt: null } });
  }

  create(data: any) {
    return this.prisma.negotiation.create({
      data,
      include: { createdBy: { select: { id: true, name: true } } },
    });
  }

  update(id: string, data: any) {
    return this.prisma.negotiation.update({
      where: { id },
      data,
      include: { createdBy: { select: { id: true, name: true } } },
    });
  }

  findNotesByNegotiationId(negotiationId: string) {
    return this.prisma.negotiationNote.findMany({
      where: { negotiationId },
      include: { user: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'asc' },
    });
  }

  createNote(negotiationId: string, userId: string, content: string) {
    return this.prisma.negotiationNote.create({
      data: { negotiationId, userId, content },
      include: { user: { select: { id: true, name: true } } },
    });
  }

  findNoteById(noteId: string) {
    return this.prisma.negotiationNote.findUnique({ where: { id: noteId } });
  }

  deleteNote(noteId: string) {
    return this.prisma.negotiationNote.delete({ where: { id: noteId } });
  }
}
