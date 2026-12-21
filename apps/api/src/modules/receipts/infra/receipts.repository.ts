import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { RECEIPT_STATUS_TO_PRISMA } from '../domain/receipts.entity';
import { syncFinancialTitleStatuses } from '../../negotiations/domain/negotiation-installments';
import { InvalidOperationException } from '../../../shared/exceptions/app.exceptions';

// Resumo da parcela/aluno para a fila de validação mostrar de quem é o
// comprovante de parcela (não há negociação para identificar).
const INSTALLMENT_SUMMARY = {
  select: {
    id: true,
    sequenceNumber: true,
    dueDate: true,
    amount: true,
    status: true,
    financialTitle: { select: { customer: { select: { id: true, name: true } } } },
  },
};

@Injectable()
export class ReceiptsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(
    negotiationId?: string,
    status?: string,
    page = 1,
    limit = 25,
    filters: { installmentId?: string; customerId?: string } = {},
  ) {
    const where: any = { deletedAt: null };
    if (negotiationId) where.negotiationId = negotiationId;
    if (filters.installmentId) where.installmentId = filters.installmentId;
    // Comprovantes das PARCELAS do aluno (os de negociação têm o próprio filtro).
    if (filters.customerId) where.installment = { financialTitle: { customerId: filters.customerId } };
    if (status) where.status = RECEIPT_STATUS_TO_PRISMA[status] ?? status;
    const skip = (page - 1) * limit;
    const [data, total] = await Promise.all([
      (this.prisma.receipt as any).findMany({
        where,
        orderBy: { uploadedAt: 'desc' },
        skip,
        take: limit,
        include: { installment: INSTALLMENT_SUMMARY },
      }),
      (this.prisma.receipt as any).count({ where }),
    ]);
    return { data, total };
  }

  findById(id: string) {
    return this.prisma.receipt.findUnique({ where: { id } });
  }

  // Dono da negociação, para escopar a listagem por negotiationId ao OPERATOR
  // que a criou. Consulta direta ao Prisma em vez de injetar NegotiationsRepository:
  // NegotiationsModule já importa ReceiptsModule, e o caminho inverso fecharia um
  // ciclo de módulos. É um único campo, não vale um forwardRef.
  async findNegotiationOwnerId(negotiationId: string): Promise<string | null> {
    const negotiation = await this.prisma.negotiation.findFirst({
      where: { id: negotiationId, deletedAt: null },
      select: { createdById: true },
    });
    return negotiation?.createdById ?? null;
  }

  // Só conta comprovantes VALIDATED (revisados por ADMIN/DEV/MANAGER) — um
  // comprovante PENDING (ainda não revisado) ou REJECTED não comprova nada.
  countValidatedByNegotiation(negotiationId: string): Promise<number> {
    return (this.prisma.receipt as any).count({ where: { negotiationId, status: 'VALIDATED', deletedAt: null } });
  }

  findInstallment(installmentId: string) {
    return this.prisma.installment.findFirst({
      where: { id: installmentId, deletedAt: null },
      select: { id: true, status: true, financialTitle: { select: { customerId: true } } },
    });
  }

  // Aluno dono da parcela, para escopar comprovante de parcela ao que o OPERATOR
  // enxerga (ver receipt-scope.ts).
  async findInstallmentCustomerId(installmentId: string): Promise<string | null> {
    const installment = await this.findInstallment(installmentId);
    return installment?.financialTitle?.customerId ?? null;
  }

  /**
   * Valida o comprovante de uma parcela e dá baixa nela, na mesma transação:
   * parcela vira PAID (valor cheio, pago agora) e o status do título é
   * recalculado — mesma regra de markPendingAsPaid e da quitação por negociação.
   * Só parcela ainda em aberto; se ela mudou desde o envio (renegociada, paga por
   * outro caminho), recusa em vez de sobrescrever.
   */
  validateInstallmentReceipt(receiptId: string, installmentId: string) {
    return this.prisma.$transaction(async (tx) => {
      const installment = await tx.installment.findFirst({
        where: { id: installmentId, deletedAt: null },
        select: { id: true, status: true, amount: true, financialTitleId: true },
      });
      if (!installment || !['PENDING', 'OVERDUE'].includes(installment.status)) {
        throw new InvalidOperationException(
          'A parcela deste comprovante não está mais em aberto (já foi paga, renegociada ou cancelada).',
        );
      }
      await tx.installment.update({
        where: { id: installment.id },
        data: { status: 'PAID', paidAmount: installment.amount, paidAt: new Date() },
      });
      await syncFinancialTitleStatuses(tx, [installment.financialTitleId]);
      return tx.receipt.update({
        where: { id: receiptId },
        data: { status: 'VALIDATED' },
        include: { installment: INSTALLMENT_SUMMARY },
      });
    });
  }

  create(data: any) {
    return this.prisma.receipt.create({ data });
  }

  updateStatus(id: string, status: string) {
    return this.prisma.receipt.update({ where: { id }, data: { status: status as any } });
  }

  softDelete(id: string) {
    return (this.prisma.receipt as any).update({ where: { id }, data: { deletedAt: new Date() } });
  }
}
