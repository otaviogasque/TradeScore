import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { BIGQUERY_INADIMPLENTES_SOURCE } from '../../financial-sync/domain/inadimplente-source-row';
import { NegotiationStatusSnapshot } from '../domain/tradescore-status-row';

@Injectable()
export class NegotiationSnapshotRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Monta o snapshot de uma negociação já resolvido em `real_id`s.
   *
   * O caminho até a origem é negociação → parcelas cobertas → ledger de
   * sincronização. Filtrar por `sourceSystem` importa: se um dia houver outra
   * origem alimentando o mesmo Postgres, devolver os ids dela para a tabela do
   * BigQuery casaria com a parcela errada na view.
   */
  async findSnapshot(negotiationId: string): Promise<NegotiationStatusSnapshot | null> {
    const negotiation = await this.prisma.negotiation.findUnique({
      where: { id: negotiationId },
      include: {
        customer: { select: { name: true, email: true } },
        coveredInstallments: {
          select: {
            installment: {
              select: {
                syncSourceRecords: {
                  where: { sourceSystem: BIGQUERY_INADIMPLENTES_SOURCE },
                  select: { externalId: true },
                },
              },
            },
          },
        },
      },
    });

    if (!negotiation) return null;

    const realIds = negotiation.coveredInstallments.flatMap((covered) =>
      covered.installment.syncSourceRecords.map((record) => record.externalId),
    );

    return {
      negotiationId: negotiation.id,
      customerName: negotiation.customer?.name ?? null,
      customerEmail: negotiation.customer?.email ?? null,
      status: negotiation.status,
      discountApprovalStatus: negotiation.discountApprovalStatus ?? null,
      originalAmount: negotiation.originalAmount,
      proposedAmount: negotiation.proposedAmount,
      discountAmount: negotiation.discountAmount,
      amountRecovered: negotiation.amountRecovered,
      remainingBalance: negotiation.remainingBalance,
      plannedInstallments: negotiation.plannedInstallments ?? null,
      updatedAt: negotiation.updatedAt,
      realIds,
    };
  }
}
