import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { NEGOTIATION_STATUS_TO_PRISMA } from '../domain/negotiations.entity';
import { completeCoveredInstallmentsTx, revertCoveredInstallmentsTx } from '../domain/negotiation-installments';

@Injectable()
export class NegotiationsRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAll(
    customerId?: string,
    status?: string,
    createdById?: string,
    includeArchived = false,
    pendingDiscountApproval = false,
  ) {
    const where: any = { deletedAt: null };
    if (!includeArchived) where.archivedAt = null;
    if (customerId) where.customerId = customerId;
    if (status) where.status = NEGOTIATION_STATUS_TO_PRISMA[status] ?? status;
    if (createdById) where.createdById = createdById;
    if (pendingDiscountApproval) where.discountApprovalStatus = 'PENDING';
    return this.prisma.negotiation.findMany({
      where,
      include: {
        createdBy: { select: { id: true, name: true } },
        paymentPlan: { orderBy: { sequenceNumber: 'asc' } },
        // Cliente embutido — a tela de Negociações usa nome/email/telefone/CPF
        // pra exibir, buscar e exportar. Sem isso, o front baixava a base
        // INTEIRA de clientes só pra resolver esses campos por linha.
        customer: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  // Usada pelo dashboard: cobre tanto a contagem de negociações ativas quanto
  // a soma de valores recuperados nos últimos meses (ver GetDashboardStatsUseCase)
  // com uma única query, sem paginar nem trazer negociações irrelevantes.
  findForStats(createdById?: string, recoveredSince?: Date) {
    const customerFilter = createdById ? { customer: { createdById } } : {};
    return this.prisma.negotiation.findMany({
      where: {
        deletedAt: null,
        ...customerFilter,
        OR: [
          { status: { in: ['IN_PROGRESS', 'AGREED'] } },
          { amountRecovered: { not: null }, updatedAt: { gte: recoveredSince } },
        ],
      },
      select: { status: true, amountRecovered: true, updatedAt: true },
    });
  }

  findActiveByCustomer(customerId: string) {
    const where: any = {
      customerId,
      deletedAt: null,
      status: { notIn: ['CANCELLED', 'COMPLETED'] },
    };
    return this.prisma.negotiation.findFirst({
      where,
      include: { createdBy: { select: { id: true, name: true } } },
    });
  }

  findById(id: string) {
    return this.prisma.negotiation.findFirst({
      where: { id, deletedAt: null },
      include: { createdBy: { select: { id: true, name: true } }, customer: true },
    });
  }

  // Só para o fluxo de restaurar — precisa encontrar a negociação MESMO já
  // descartada (findById normal filtra deletedAt: null e nunca a encontraria).
  findByIdIncludingDeleted(id: string) {
    return this.prisma.negotiation.findFirst({
      where: { id },
      include: { createdBy: { select: { id: true, name: true } }, customer: true },
    });
  }

  findAllDiscarded(customerId?: string) {
    const where: any = { deletedAt: { not: null } };
    if (customerId) where.customerId = customerId;
    return this.prisma.negotiation.findMany({
      where,
      // Mesmo motivo do findAll — a tela de descartadas usa a mesma tabela e
      // precisa do cliente embutido pra exibir/buscar sem baixar a base toda.
      include: { createdBy: { select: { id: true, name: true } }, customer: true },
      orderBy: { deletedAt: 'desc' },
    });
  }

  softDelete(id: string) {
    return this.prisma.negotiation.update({ where: { id }, data: { deletedAt: new Date() } });
  }

  archive(id: string) {
    return this.prisma.negotiation.update({
      where: { id },
      data: { archivedAt: new Date() },
      include: { createdBy: { select: { id: true, name: true } } },
    });
  }

  restore(id: string) {
    return this.prisma.negotiation.update({ where: { id }, data: { deletedAt: null } });
  }

  create(data: any) {
    return this.prisma.negotiation.create({
      data,
      include: { createdBy: { select: { id: true, name: true } } },
    });
  }

  // Cria a negociação já vinculada às parcelas selecionadas (NegotiationInstallment),
  // marcando-as RENEGOTIATED e os títulos afetados como IN_NEGOTIATION — é assim
  // que elas saem do somatório de saldo aberto do cliente (deriveCustomerSummary só
  // soma PENDING/OVERDUE) no exato momento em que entram em negociação.
  createWithInstallments(
    data: any,
    installments: { id: string; amount: Prisma.Decimal | number; financialTitleId: string }[],
  ) {
    const originalAmount = installments.reduce((sum, i) => sum + Number(i.amount), 0);
    return this.prisma.$transaction(async (tx) => {
      const negotiation = await tx.negotiation.create({
        data: { ...data, originalAmount },
        include: { createdBy: { select: { id: true, name: true } } },
      });

      await tx.negotiationInstallment.createMany({
        data: installments.map((i) => ({ negotiationId: negotiation.id, installmentId: i.id })),
      });

      await tx.installment.updateMany({
        where: { id: { in: installments.map((i) => i.id) } },
        data: { status: 'RENEGOTIATED' },
      });

      const financialTitleIds = [...new Set(installments.map((i) => i.financialTitleId))];
      await tx.financialTitle.updateMany({
        where: { id: { in: financialTitleIds }, status: { in: ['OPEN', 'PARTIALLY_PAID'] } },
        data: { status: 'IN_NEGOTIATION' },
      });

      return negotiation;
    });
  }

  update(id: string, data: any) {
    return this.prisma.negotiation.update({
      where: { id },
      data,
      include: { createdBy: { select: { id: true, name: true } } },
    });
  }

  // Usado pelo encerramento (cancelamento): além de atualizar a negociação,
  // devolve ao estado aberto as parcelas que ela cobria (ver revertCoveredInstallmentsTx).
  closeAndRevertInstallments(id: string, data: any) {
    return this.prisma.$transaction(async (tx) => {
      const negotiation = await tx.negotiation.update({
        where: { id },
        data,
        include: { createdBy: { select: { id: true, name: true } } },
      });
      await revertCoveredInstallmentsTx(tx, id);
      return negotiation;
    });
  }

  // Quais das parcelas informadas já estão cobertas por outra negociação ainda
  // ativa (qualquer status exceto CANCELLED) — usado para impedir negociar
  // duas vezes a mesma parcela.
  async findActiveNegotiationInstallmentIds(installmentIds: string[]): Promise<string[]> {
    if (installmentIds.length === 0) return [];
    const links = await this.prisma.negotiationInstallment.findMany({
      where: {
        installmentId: { in: installmentIds },
        negotiation: { status: { not: 'CANCELLED' }, deletedAt: null },
      },
      select: { installmentId: true },
    });
    return links.map((link) => link.installmentId);
  }

  // Registra que `amount` foi recuperado por essa negociação (pagamento confirmado
  // via gateway ou aprovação manual). Não abre transação própria — o chamador decide
  // se isso faz parte de uma transação maior (ex.: junto da confirmação da Charge)
  // ou de uma dedicada (ex.: aprovação manual, ver registerRecoveryAndComplete).
  async registerRecoveryTx(
    tx: Prisma.TransactionClient,
    negotiationId: string,
    amount: number,
  ): Promise<{ negotiation: any; justCompleted: boolean }> {
    const negotiation = await tx.negotiation.findUniqueOrThrow({ where: { id: negotiationId } });
    const baseRemaining =
      negotiation.remainingBalance != null
        ? Number(negotiation.remainingBalance)
        : Number(negotiation.proposedAmount);
    const amountRecovered = Number(negotiation.amountRecovered ?? 0) + amount;
    const remainingBalance = Math.max(0, baseRemaining - amount);
    const justCompleted = remainingBalance <= 0 && negotiation.status !== 'COMPLETED';

    const updated = await tx.negotiation.update({
      where: { id: negotiationId },
      data: {
        amountRecovered,
        remainingBalance,
        ...(justCompleted ? { status: 'COMPLETED' } : {}),
      },
      include: { customer: { select: { name: true } } },
    });

    return { negotiation: updated, justCompleted };
  }

  // Usado pela aprovação manual — abre sua própria transação (diferente do fluxo de
  // billing, que já roda dentro da transação de confirmação da Charge/Payment).
  registerRecoveryAndComplete(negotiationId: string, amount: number) {
    return this.prisma.$transaction(async (tx) => {
      const result = await this.registerRecoveryTx(tx, negotiationId, amount);
      if (result.justCompleted) {
        await completeCoveredInstallmentsTx(tx, negotiationId);
      }
      return result;
    });
  }

  findNotesByNegotiationId(negotiationId: string) {
    return this.prisma.negotiationNote.findMany({
      where: { negotiationId },
      include: { user: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'asc' },
    });
  }

  createNote(negotiationId: string, userId: string, content: string) {
    return this.prisma.negotiationNote.create({
      data: { negotiationId, userId, content },
      include: { user: { select: { id: true, name: true } } },
    });
  }

  findNoteById(noteId: string) {
    return this.prisma.negotiationNote.findUnique({ where: { id: noteId } });
  }

  deleteNote(noteId: string) {
    return this.prisma.negotiationNote.delete({ where: { id: noteId } });
  }
}
