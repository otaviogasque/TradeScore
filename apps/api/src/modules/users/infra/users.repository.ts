import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';

@Injectable()
export class UsersRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(page: number, limit: number, search?: string) {
    const skip = (page - 1) * limit;
    const where = {
      deletedAt: null,
      ...(search ? {
        OR: [
          { name: { contains: search, mode: 'insensitive' as const } },
          { email: { contains: search, mode: 'insensitive' as const } },
          { department: { contains: search, mode: 'insensitive' as const } },
        ],
      } : {}),
    };
    const [data, total] = await Promise.all([
      this.prisma.user.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take: limit }),
      this.prisma.user.count({ where }),
    ]);
    return { data, total };
  }

  findById(id: string) {
    return this.prisma.user.findFirst({ where: { id, deletedAt: null } });
  }

  findByEmail(email: string) {
    return this.prisma.user.findFirst({ where: { email, deletedAt: null } });
  }

  softDelete(id: string) {
    return this.prisma.user.update({ where: { id }, data: { deletedAt: new Date() } });
  }

  create(data: {
    name: string;
    email: string;
    passwordHash: string;
    role: any;
    department?: string;
    phone?: string;
    ddi?: string;
  }) {
    return this.prisma.user.create({ data });
  }

  update(id: string, data: {
    name?: string;
    email?: string;
    passwordHash?: string;
    role?: any;
    department?: string;
    phone?: string;
    ddi?: string;
    status?: any;
    customPermissions?: any;
  }) {
    return this.prisma.user.update({ where: { id }, data });
  }
}

