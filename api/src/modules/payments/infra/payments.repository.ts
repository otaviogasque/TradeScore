import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma.service';

@Injectable()
export class PaymentsRepository {
    constructor(private readonly prisma: PrismaService) { }

    async create(data: any) {
        return this.prisma.paymentLink.create({ data });
    }

    async createMany(data: any[]) {
        return this.prisma.paymentLink.createMany({ data });
    }

    async findAll(filters?: { debtorId?: string; negotiationId?: string; status?: string }) {
        return this.prisma.paymentLink.findMany({
            where: {
                ...(filters?.debtorId && { debtorId: filters.debtorId }),
                ...(filters?.negotiationId && { negotiationId: filters.negotiationId }),
                ...(filters?.status && { status: filters.status }),
            },
            orderBy: { createdAt: 'desc' },
        });
    }

    async findById(id: string) {
        return this.prisma.paymentLink.findUnique({ where: { id } });
    }

    async update(id: string, data: any) {
        return this.prisma.paymentLink.update({ where: { id }, data });
    }
}