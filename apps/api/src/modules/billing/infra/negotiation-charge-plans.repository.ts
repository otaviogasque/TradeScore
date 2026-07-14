import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { ChargeMethod, NegotiationChargePlanStatus } from '@prisma/client';

interface CreateNegotiationChargePlanInput {
  negotiationId: string;
  method: ChargeMethod;
  totalValue: number;
  installments: number;
  firstDueDate: Date;
}

@Injectable()
export class NegotiationChargePlansRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(input: CreateNegotiationChargePlanInput) {
    return this.prisma.negotiationChargePlan.create({ data: input });
  }

  updateStatus(id: string, status: NegotiationChargePlanStatus) {
    return this.prisma.negotiationChargePlan.update({ where: { id }, data: { status } });
  }
}
