import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma.service';

@Injectable()
export class AuditRepository {
    constructor(private readonly prisma: PrismaService) { }

    async create(data: any) {
        return this.prisma.activityLog.create({ data });
    }

    async findAll(filters?: { userId?: string; module?: string }) {
        return this.prisma.activityLog.findMany({
            where: {
                ...(filters?.userId && { userId: filters.userId }),
                ...(filters?.module && { module: filters.module }),
            },
            orderBy: { createdAt: 'desc' },
        });
    }
}