import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { ChargeMethod, NegotiationChargePlan, NegotiationChargePlanStatus } from '@prisma/client';
import { tabela } from '../../../infra/prisma/schema-qualificado';
import { ResourceConflictException } from '../../../shared/exceptions/app.exceptions';

interface CreateNegotiationChargePlanInput {
  negotiationId: string;
  method: ChargeMethod;
  totalValue: number;
  installments: number;
  firstDueDate: Date;
  currency?: string;
  totalValueBrl?: number;
  isDownPayment?: boolean;
  status?: NegotiationChargePlanStatus;
}

@Injectable()
export class NegotiationChargePlansRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(input: CreateNegotiationChargePlanInput) {
    return this.prisma.negotiationChargePlan.create({ data: input });
  }

  /**
   * Cria os planos de uma geração inteira segurando a negociação (OBS-002 do
   * relatório de segurança de 10/11/2026).
   *
   * Antes, a checagem "já tem plano gerado?" rodava fora de qualquer trava: duas
   * requisições simultâneas com itens diferentes (duas abas, dois operadores)
   * passavam as duas e emitiam dois conjuntos de cobrança. O índice único de
   * idempotencyKey só barra pedido IGUAL — a chave inclui valor e vencimento.
   *
   * Aqui: trava a linha da negociação (FOR UPDATE), relê os planos, aplica a
   * regra recebida e grava todos como PENDING antes de soltar. A segunda
   * requisição espera a trava e, ao reler, encontra os PENDING da primeira —
   * `assertLivre` recusa. As chamadas aos gateways ficam FORA da transação de
   * propósito: segurar a trava (e uma conexão do pool) durante Asaas/PayPal
   * estouraria o timeout de transação do Prisma.
   */
  createClaimingNegotiation(
    negotiationId: string,
    inputs: CreateNegotiationChargePlanInput[],
    assertLivre: (planosAtuais: NegotiationChargePlan[]) => void,
  ): Promise<NegotiationChargePlan[]> {
    return this.prisma.$transaction(async (tx) => {
      // tabela(...) e não "negotiations" solto: ver schema-qualificado.ts.
      const travada = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM ${tabela('negotiations')} WHERE id = ${negotiationId} FOR UPDATE
      `;
      // Travou nada = não dá para afirmar que a geração é exclusiva; falhar alto.
      if (travada.length !== 1) {
        throw new ResourceConflictException('Não foi possível reservar a negociação para gerar as cobranças.');
      }

      assertLivre(await tx.negotiationChargePlan.findMany({ where: { negotiationId } }));

      const criados: NegotiationChargePlan[] = [];
      for (const data of inputs) {
        criados.push(await tx.negotiationChargePlan.create({ data }));
      }
      return criados;
    });
  }

  updateStatus(id: string, status: NegotiationChargePlanStatus) {
    return this.prisma.negotiationChargePlan.update({ where: { id }, data: { status } });
  }

  findById(id: string) {
    return this.prisma.negotiationChargePlan.findUnique({ where: { id } });
  }

  // Liberação dos boletos futuros: quem trocar AWAITING_RELEASE → PENDING primeiro
  // gera o boleto. O termo OK e a confirmação da entrada podem disparar a liberação
  // ao mesmo tempo; sem essa troca atômica os dois emitiriam o mesmo boleto.
  async claimAwaitingRelease(id: string): Promise<boolean> {
    const { count } = await this.prisma.negotiationChargePlan.updateMany({
      where: { id, status: 'AWAITING_RELEASE' },
      data: { status: 'PENDING' },
    });
    return count === 1;
  }

  // Planos da negociação com o status das cobranças — é o que diz se a entrada
  // já está paga (isDownPaymentPaid).
  findAllByNegotiationIdWithCharges(negotiationId: string) {
    return this.prisma.negotiationChargePlan.findMany({
      where: { negotiationId },
      include: { charges: { select: { id: true, status: true } } },
      orderBy: { createdAt: 'asc' },
    });
  }

  // A cobrança confirmada é de uma linha de entrada? Só nesse caso a confirmação
  // pode liberar boletos futuros.
  findDownPaymentPlanByChargeId(chargeId: string) {
    return this.prisma.negotiationChargePlan.findFirst({
      where: { isDownPayment: true, charges: { some: { id: chargeId } } },
      select: { id: true, negotiationId: true },
    });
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
