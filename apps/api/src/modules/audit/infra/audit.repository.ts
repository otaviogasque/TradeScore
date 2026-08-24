import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../infra/prisma/prisma.service';

export interface AuditListFilters {
  userId?: string;
  // Um ou mais módulos (a tela expande um módulo normalizado para todos os
  // valores crus/legados que mapeiam pra ele — ver MODULE_NORMALIZE no front).
  modules?: string[];
  action?: string;
  search?: string;
  startDate?: string;
  endDate?: string;
}

@Injectable()
export class AuditRepository {
  constructor(private readonly prisma: PrismaService) {}

  private buildWhere(filters: AuditListFilters): Prisma.ActivityLogWhereInput {
    const where: Prisma.ActivityLogWhereInput = {};
    if (filters.userId) where.userId = filters.userId;
    if (filters.modules?.length) where.module = { in: filters.modules };
    if (filters.action) where.action = filters.action;
    if (filters.startDate || filters.endDate) {
      where.createdAt = {
        ...(filters.startDate ? { gte: new Date(filters.startDate) } : {}),
        // Fim do dia — sem isso, endDate=hoje excluiria os registros de hoje
        // (a data crua vem como "AAAA-MM-DD", meia-noite).
        ...(filters.endDate ? { lte: new Date(`${filters.endDate}T23:59:59.999`) } : {}),
      };
    }
    if (filters.search) {
      const contains = { contains: filters.search, mode: 'insensitive' as const };
      where.OR = [
        { action: contains },
        { module: contains },
        { details: contains },
        { user: { name: contains } },
      ];
    }
    return where;
  }

  async findAll(filters: AuditListFilters, page = 1, limit = 25) {
    const where = this.buildWhere(filters);
    const skip = (page - 1) * limit;
    const [data, total] = await Promise.all([
      this.prisma.activityLog.findMany({
        where,
        include: { user: { select: { id: true, name: true } } },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.activityLog.count({ where }),
    ]);
    return { data, total };
  }

  // Agregados para os cards e os dropdowns da tela — calculados sobre a base
  // inteira (não a página atual), mas sem trazer nenhuma linha de log: só
  // contagens e os valores distintos de module/action (baixa cardinalidade).
  async stats() {
    const [totalCount, userGroups, moduleGroups, actionGroups] = await Promise.all([
      this.prisma.activityLog.count(),
      this.prisma.activityLog.groupBy({ by: ['userId'] }),
      this.prisma.activityLog.groupBy({ by: ['module'] }),
      this.prisma.activityLog.groupBy({ by: ['action'] }),
    ]);
    return {
      totalCount,
      distinctUsers: userGroups.length,
      modules: moduleGroups.map((g) => g.module),
      actions: actionGroups.map((g) => g.action),
    };
  }

  create(data: any) {
    return this.prisma.activityLog.create({
      data,
      include: { user: { select: { id: true, name: true } } },
    });
  }
}
