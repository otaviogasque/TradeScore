import { Injectable } from '@nestjs/common';
import { CommissionsRepository } from '../infra/commissions.repository';
import { UserCommissionSummary, DEFAULT_COMMISSION_PERCENTAGE } from '../domain/commission.entity';

@Injectable()
export class GetCommissionsUseCase {
  constructor(private readonly repo: CommissionsRepository) {}

  async execute(startDate?: string, endDate?: string, userId?: string): Promise<UserCommissionSummary[]> {
    const [negotiations, rules] = await Promise.all([
      this.repo.findAllNegotiationsSettled(startDate, endDate, userId),
      this.repo.findAllRules(),
    ]);

    const ruleMap = new Map<string, number>(rules.map(r => [r.paymentMethod, Number(r.percentage)]));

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
        // Payment method agora vive em FinancialTitle, não em Customer — sem
        // vínculo direto ainda entre Negotiation e o(s) título(s) cobertos
        // (NegotiationInstallment), cai no rate padrão até essa cobertura ser
        // implementada.
        const paymentMethod = '';
        const rate = ruleMap.get(paymentMethod) ?? DEFAULT_COMMISSION_PERCENTAGE;
        const recovered = Number(neg.amountRecovered ?? 0);
        totalRecovered += recovered;
        totalCommission += (recovered * rate) / 100;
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
