import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';

@Injectable()
export class UsersRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(page: number, limit: number) {
    const skip = (page - 1) * limit;
    const [data, total] = await Promise.all([
      this.prisma.user.findMany({
        where: { deletedAt: null },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.user.count({ where: { deletedAt: null } }),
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
  }) {
    return this.prisma.user.update({ where: { id }, data });
  }
}

