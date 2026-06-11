import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma.service';

@Injectable()
export class ListReportsUseCase {
    constructor(private readonly prisma: PrismaService) { }

    async execute(filters: any) {
        const { module, startDate, endDate } = filters;

        const where: any = {};
        if (module) where.module = module;
        if (startDate || endDate) {
            where.createdAt = {};
            if (startDate) where.createdAt.gte = new Date(startDate);
            if (endDate) where.createdAt.lte = new Date(endDate);
        }

        const [activityLogs, totalDebtors, totalNegotiations] = await Promise.all([
            this.prisma.activityLog.findMany({ where, orderBy: { createdAt: 'desc' }, take: 100 }),
            this.prisma.debtor.count({ where: { deletedAt: null } }),
            this.prisma.negotiation.count({ where: { deletedAt: null } }),
        ]);

        return {
            summary: {
                totalDebtors,
                totalNegotiations,
                totalLogs: activityLogs.length,
            },
            activityLogs,
        };
    }
}