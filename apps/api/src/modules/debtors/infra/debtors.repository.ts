import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { DEBTOR_STATUS_TO_PRISMA } from '../domain/debtors.entity';

@Injectable()
export class DebtorsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(status?: string, search?: string, createdById?: string, page = 1, limit = 25) {
    const AND: any[] = [{ deletedAt: null }];
    if (status) AND.push({ status: DEBTOR_STATUS_TO_PRISMA[status] ?? status });
    if (search) {
      AND.push({
        OR: [
          { name: { contains: search, mode: 'insensitive' } },
          { cpfCnpj: { contains: search, mode: 'insensitive' } },
          { email: { contains: search, mode: 'insensitive' } },
        ],
      });
    }
    if (createdById) {
      AND.push({
        OR: [
          { createdById },
          { negotiations: { some: { createdById, deletedAt: null } } },
        ],
      });
    }
    const where = { AND };
    const skip = (page - 1) * limit;
    const [data, total] = await Promise.all([
      this.prisma.debtor.findMany({
        where,
        include: { createdBy: { select: { id: true, name: true } } },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.debtor.count({ where }),
    ]);
    return { data, total };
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

  findNoteById(noteId: string) {
    return this.prisma.debtorNote.findUnique({ where: { id: noteId } });
  }

  deleteNote(noteId: string) {
    return this.prisma.debtorNote.delete({ where: { id: noteId } });
  }
}
