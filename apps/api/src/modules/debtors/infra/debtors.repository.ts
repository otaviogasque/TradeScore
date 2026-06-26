import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { DEBTOR_STATUS_TO_PRISMA } from '../domain/debtors.entity';

@Injectable()
export class DebtorsRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAll(status?: string, search?: string, createdById?: string) {
    const where: any = { deletedAt: null };
    if (status) where.status = DEBTOR_STATUS_TO_PRISMA[status] ?? status;
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { cpfCnpj: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
      ];
    }
    if (createdById) where.negotiations = { some: { createdById, deletedAt: null } };
    return this.prisma.debtor.findMany({ where, orderBy: { createdAt: 'desc' } });
  }

  findById(id: string) {
    return this.prisma.debtor.findFirst({ where: { id, deletedAt: null } });
  }

  create(data: any) {
    return this.prisma.debtor.create({ data });
  }

  update(id: string, data: any) {
    return this.prisma.debtor.update({ where: { id }, data });
  }

  softDelete(id: string) {
    return this.prisma.debtor.update({ where: { id }, data: { deletedAt: new Date() } });
  }

  createNote(data: { debtorId: string; userId: string; content: string }) {
    return this.prisma.debtorNote.create({
      data,
      include: { user: { select: { id: true, name: true, role: true } } },
    });
  }

  findNotesByDebtor(debtorId: string) {
    return this.prisma.debtorNote.findMany({
      where: { debtorId },
      include: { user: { select: { id: true, name: true, role: true } } },
      orderBy: { createdAt: 'asc' },
    });
  }
}
