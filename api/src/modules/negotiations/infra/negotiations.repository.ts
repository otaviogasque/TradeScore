import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma.service';

@Injectable()
export class NegotiationsRepository {
    constructor(private readonly prisma: PrismaService) { }

    async create(data: any) {
        const { negotiationInstallments, ...negotiationData } = data;

        return this.prisma.negotiation.create({
            data: {
                ...negotiationData,
                negotiationInstallments: negotiationInstallments
                    ? { create: negotiationInstallments }
                    : undefined,
            },
            include: { negotiationInstallments: true },
        });
    }

    async findAll(filters?: { debtorId?: string; status?: string }) {
        return this.prisma.negotiation.findMany({
            where: {
                ...(filters?.debtorId && { debtorId: filters.debtorId }),
                ...(filters?.status && { status: filters.status }),
            },
            include: {
                negotiationInstallments: true,
                debtor: true,
            },
            orderBy: { createdAt: 'desc' },
        });
    }

    async findById(id: string) {
        return this.prisma.negotiation.findUnique({
            where: { id },
            include: {
                negotiationInstallments: true,
                debtor: true,
                paymentLinks: true,
            },
        });
    }

    async update(id: string, data: any) {
        const { negotiationInstallments, ...negotiationData } = data;

        if (negotiationInstallments) {
            for (const installment of negotiationInstallments) {
                if (installment.id) {
                    await this.prisma.negotiationInstallment.update({
                        where: { id: installment.id },
                        data: installment,
                    });
                }
            }
        }

        return this.prisma.negotiation.update({
            where: { id },
            data: negotiationData,
            include: { negotiationInstallments: true },
        });
    }
}