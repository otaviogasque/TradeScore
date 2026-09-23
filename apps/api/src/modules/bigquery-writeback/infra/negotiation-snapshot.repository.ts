import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { BIGQUERY_INADIMPLENTES_SOURCE } from '../../financial-sync/domain/inadimplente-source-row';
import { NegotiationStatusSnapshot } from '../domain/tradescore-status-row';

@Injectable()
export class NegotiationSnapshotRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Monta o snapshot de uma negociação já resolvido nos `id`s da origem.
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

    // `externalId` é o `id` da `inadimplentes` desde 21/09/2026 — ver
    // externalIdFor em financial-sync.mapper.ts e o comentário de
    // TradeScoreStatusRow sobre por que não é o `real_id`.
    const sourceIds = negotiation.coveredInstallments.flatMap((covered) =>
      covered.installment.syncSourceRecords.map((record) => record.externalId),
    );

    return {
      negotiationId: negotiation.id,
      customerName: negotiation.customer?.name ?? null,
      customerEmail: negotiation.customer?.email ?? null,
      // Exclusão é soft-delete: `status` continua o que era antes (PENDING,
      // AGREED...). Devolver esse status faria o BigQuery seguir mostrando uma
      // negociação ativa sobre parcelas que voltaram a estar em aberto. DELETED
      // não existe no enum do Prisma — é um valor só do lado do BigQuery, para
      // quem consulta saber que aquela negociação deixou de valer.
      status: negotiation.deletedAt ? 'DELETED' : negotiation.status,
      discountApprovalStatus: negotiation.discountApprovalStatus ?? null,
      originalAmount: negotiation.originalAmount,
      proposedAmount: negotiation.proposedAmount,
      discountAmount: negotiation.discountAmount,
      amountRecovered: negotiation.amountRecovered,
      remainingBalance: negotiation.remainingBalance,
      plannedInstallments: negotiation.plannedInstallments ?? null,
      updatedAt: negotiation.updatedAt,
      sourceIds,
    };
  }
}
