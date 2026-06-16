import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';

@Injectable()
export class AuditRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAll(userId?: string, module?: string) {
    const where: any = {};
    if (userId) where.userId = userId;
    if (module) where.module = module;
    return this.prisma.activityLog.findMany({
      where,
      include: { user: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  create(data: any) {
    return this.prisma.activityLog.create({
      data,
      include: { user: { select: { id: true, name: true } } },
    });
  }
}
