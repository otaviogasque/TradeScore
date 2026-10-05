import { Injectable } from '@nestjs/common';
import { CommissionsRepository } from '../infra/commissions.repository';
import { UserCommissionSummary } from '../domain/commission.entity';
import { CommissionSnapshot, snapshotFor, splitCommission } from '../domain/commission-policy';

@Injectable()
export class GetCommissionsUseCase {
  constructor(private readonly repo: CommissionsRepository) {}

  async execute(startDate?: string, endDate?: string, userId?: string): Promise<UserCommissionSummary[]> {
    const negotiations = await this.repo.findAllNegotiationsSettled(startDate, endDate);
    const config = await this.repo.getConfig();

    // Negociação com comissão gravada usa a fotografia do acordo (taxa, atraso e
    // split daquele dia); sem ela, calcula com a configuração atual. O valor é
    // sempre o recebido ATÉ AGORA — parcelas pagas depois do acordo entram.
    const stored = await this.repo.findCommissionsByNegotiationIds(negotiations.map((n) => n.id));
    const storedByNegotiation = new Map(stored.map((c) => [c.negotiationId, c]));

    const byUser = new Map<string, UserCommissionSummary>();
    const linha = (id: string, name?: string) => {
      let row = byUser.get(id);
      if (!row) {
        row = {
          userId: id,
          userName: name ?? '',
          totalNegotiations: 0,
          totalRecovered: 0,
          effectiveRate: 0,
          commission: 0,
          ownCommission: 0,
          partnerCommission: 0,
        };
        byUser.set(id, row);
      }
      if (name && !row.userName) row.userName = name;
      return row;
    };

    const comissaoBrutaPorUsuario = new Map<string, number>();
    for (const neg of negotiations) {
      const gravada = storedByNegotiation.get(neg.id);
      const snapshot: CommissionSnapshot = gravada && gravada.negotiatorShare != null
        ? {
            rate: Number(gravada.rate),
            daysOverdue: gravada.daysOverdue ?? 0,
            partnerId: gravada.partnerId,
            negotiatorShare: Number(gravada.negotiatorShare),
          }
        : snapshotFor(neg, neg.coveredInstallments.map((c) => c.installment.dueDate), config);

      const recovered = Number(neg.amountRecovered ?? 0);
      const split = splitCommission(recovered, snapshot);

      const negociador = linha(neg.createdById, neg.createdBy?.name);
      negociador.totalNegotiations += 1;
      negociador.totalRecovered += recovered;
      negociador.ownCommission += split.negotiator;
      comissaoBrutaPorUsuario.set(neg.createdById, (comissaoBrutaPorUsuario.get(neg.createdById) ?? 0) + split.total);

      if (snapshot.partnerId && split.partner > 0) {
        linha(snapshot.partnerId).partnerCommission += split.partner;
      }
    }

    // Parceira que só aparece como dupla não veio no include de createdBy.
    const semNome = [...byUser.values()].filter((r) => !r.userName).map((r) => r.userId);
    for (const u of await this.repo.findUserNames(semNome)) linha(u.id, u.name);

    const round2 = (n: number) => Math.round(n * 100) / 100;
    return [...byUser.values()]
      .filter((r) => !userId || r.userId === userId)
      .map((r) => {
        const bruta = comissaoBrutaPorUsuario.get(r.userId) ?? 0;
        return {
          ...r,
          userName: r.userName || 'Desconhecido',
          totalRecovered: round2(r.totalRecovered),
          ownCommission: round2(r.ownCommission),
          partnerCommission: round2(r.partnerCommission),
          commission: round2(r.ownCommission + r.partnerCommission),
          // Percentual médio da faixa de atraso nas negociações da pessoa (antes
          // do split) — mostra se ela tem recuperado dívida antiga ou recente.
          effectiveRate: r.totalRecovered > 0 ? Math.round((bruta / r.totalRecovered) * 10000) / 100 : 0,
        };
      })
      .sort((a, b) => b.commission - a.commission);
  }
}
