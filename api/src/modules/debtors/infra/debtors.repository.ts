import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma.service';

@Injectable()
export class DebtorsRepository {
    constructor(private readonly prisma: PrismaService) { }

    async create(data: any) {
        return this.prisma.debtor.create({ data });
    }

    async findAll(filters?: { status?: string; search?: string }) {
        return this.prisma.debtor.findMany({
            where: {
                ...(filters?.status && { status: filters.status }),
                ...(filters?.search && {
                    OR: [
                        { name: { contains: filters.search, mode: 'insensitive' } },
                        { email: { contains: filters.search, mode: 'insensitive' } },
                        { cpfCnpj: { contains: filters.search } },
                        { phone: { contains: filters.search } },
                    ],
                }),
            },
            orderBy: { createdAt: 'desc' },
        });
    }

    async findById(id: string) {
        return this.prisma.debtor.findUnique({
            where: { id },
            include: {
                negotiations: {
                    include: {
                        negotiationInstallments: true,
                        paymentLinks: true,
                    },
                },
            },
        });
    }

    async update(id: string, data: any) {
        return this.prisma.debtor.update({ where: { id }, data });
    }

    async delete(id: string) {
        return this.prisma.debtor.update({
            where: { id },
            data: { status: 'inativo' },
        });
    }
}