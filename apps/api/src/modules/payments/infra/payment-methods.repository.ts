import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';

@Injectable()
export class PaymentMethodsRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAll(onlyEnabled?: boolean) {
    const where = onlyEnabled ? { enabled: true } : {};
    return this.prisma.paymentMethod.findMany({ where, orderBy: { createdAt: 'desc' } });
  }

  findById(id: string) {
    return this.prisma.paymentMethod.findUnique({ where: { id } });
  }

  create(data: any) {
    return this.prisma.paymentMethod.create({ data });
  }

  update(id: string, data: any) {
    return this.prisma.paymentMethod.update({ where: { id }, data });
  }

  delete(id: string) {
    return this.prisma.paymentMethod.delete({ where: { id } });
  }
}
