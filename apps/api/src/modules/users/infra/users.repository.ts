import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';

@Injectable()
export class UsersRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAll() {
    return this.prisma.user.findMany({ where: { deletedAt: null }, orderBy: { createdAt: 'desc' } });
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

