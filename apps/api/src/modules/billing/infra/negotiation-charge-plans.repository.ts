import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { ChargeMethod, NegotiationChargePlanStatus } from '@prisma/client';

interface CreateNegotiationChargePlanInput {
  negotiationId: string;
  method: ChargeMethod;
  totalValue: number;
  installments: number;
  firstDueDate: Date;
  currency?: string;
  totalValueBrl?: number;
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

  findById(id: string) {
    return this.prisma.negotiationChargePlan.findUnique({ where: { id } });
  }

  // Todo item configurado numa negociação vira um plano. Os "manuais" também geram
  // Charge normalmente hoje (gateway=MANUAL, ver GenerateNegotiationChargesUseCase) —
  // só fica SKIPPED o método sem nenhum gateway automático nem confirmação manual
  // aplicável (config inconsistente no catálogo). Mesmo assim mantém a listagem por
  // plano: é a única forma de saber que uma forma de pagamento foi configurada mesmo
  // quando a tentativa de gerar cobrança falhou (FAILED) ou foi pulada (SKIPPED).
  findAllByNegotiationId(negotiationId: string) {
    return this.prisma.negotiationChargePlan.findMany({
      where: { negotiationId },
      orderBy: { createdAt: 'asc' },
    });
  }

  // Mesma coisa, pra todas as negociações de um cliente numa consulta só —
  // usada por GetCustomerPaymentsOverviewUseCase (ver payments.repository.ts
  // findManyWithHistoryByCustomerId pro mesmo motivo).
  findAllByCustomerId(customerId: string) {
    return this.prisma.negotiationChargePlan.findMany({
      where: { negotiation: { customerId } },
      orderBy: { createdAt: 'asc' },
    });
  }
}
