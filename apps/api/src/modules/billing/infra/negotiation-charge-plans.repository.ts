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

  // Todo item configurado numa negociação vira um plano, mesmo os "manuais" que
  // nunca geram Charge (ficam SKIPPED) — é a única forma de saber que essa forma de
  // pagamento foi configurada, já que ela nunca aparece na lista de Charges.
  findAllByNegotiationId(negotiationId: string) {
    return this.prisma.negotiationChargePlan.findMany({
      where: { negotiationId },
      orderBy: { createdAt: 'asc' },
    });
  }
}
