import { Injectable } from '@nestjs/common';
import { CommissionsRepository } from '../infra/commissions.repository';
import { UserCommissionSummary, DEFAULT_COMMISSION_PERCENTAGE } from '../domain/commission.entity';

@Injectable()
export class GetCommissionsUseCase {
  constructor(private readonly repo: CommissionsRepository) {}

  async execute(startDate?: string, endDate?: string, userId?: string): Promise<UserCommissionSummary[]> {
    const negotiations = await this.repo.findAllNegotiationsSettled(startDate, endDate, userId);

    // Comissão já registrada (snapshot no fechamento) por negociação — para as
    // negociações já pagas, mantemos esse valor; as pendentes recalculam com a
    // taxa ATUAL do usuário, então alterar o % em Usuários reflete aqui.
    const storedCommissions = await this.repo.findCommissionsByNegotiationIds(negotiations.map((n: any) => n.id));
    const commissionByNegotiation = new Map<string, { amount: number; rate: number }>(
      storedCommissions.map((c: any) => [c.negotiationId, { amount: Number(c.amount), rate: Number(c.rate) }]),
    );

    const byUser = new Map<string, { userName: string; negotiations: any[] }>();
    for (const neg of negotiations) {
      const uid = neg.createdById;
      if (!byUser.has(uid)) {
        byUser.set(uid, { userName: neg.createdBy?.name ?? 'Desconhecido', negotiations: [] });
      }
      byUser.get(uid)!.negotiations.push(neg);
    }

    return Array.from(byUser.entries()).map(([uid, { userName, negotiations: negs }]) => {
      let totalRecovered = 0;
      let totalCommission = 0;

      for (const neg of negs) {
        const recovered = Number(neg.amountRecovered ?? 0);
        totalRecovered += recovered;

        const stored = commissionByNegotiation.get(neg.id);
        if (stored) {
          // Já registrada/paga → mantém o valor do fechamento (snapshot).
          totalCommission += stored.amount;
        } else {
          // Pendente → usa a taxa individual ATUAL do usuário (fallback no padrão).
          const rate = neg.createdBy?.commissionRate != null
            ? Number(neg.createdBy.commissionRate)
            : DEFAULT_COMMISSION_PERCENTAGE;
          totalCommission += (recovered * rate) / 100;
        }
      }

      const effectiveRate =
        totalRecovered > 0
          ? Math.round((totalCommission / totalRecovered) * 10000) / 100
          : 0;

      return {
        userId: uid,
        userName,
        totalNegotiations: negs.length,
        totalRecovered,
        effectiveRate,
        commission: totalCommission,
      };
    });
  }
}
