import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma.service';

@Injectable()
export class ReceiptsRepository {
    constructor(private readonly prisma: PrismaService) { }

    async create(data: any) {
        return this.prisma.receipt.create({ data });
    }

    async findAll(filters?: { debtorId?: string; negotiationId?: string }) {
        return this.prisma.receipt.findMany({
            where: {
                ...(filters?.debtorId && { debtorId: filters.debtorId }),
                ...(filters?.negotiationId && { negotiationId: filters.negotiationId }),
            },
            orderBy: { uploadedAt: 'desc' },
        });
    }

    async findById(id: string) {
        return this.prisma.receipt.findUnique({ where: { id } });
    }
}