import { Injectable } from '@nestjs/common';
import { CommissionsRepository } from '../infra/commissions.repository';
import { UserCommissionSummary, DEFAULT_COMMISSION_RATE } from '../domain/commission.entity';

@Injectable()
export class GetCommissionsUseCase {
  constructor(private readonly repo: CommissionsRepository) {}

  async execute(startDate?: string, endDate?: string, userId?: string): Promise<UserCommissionSummary[]> {
    const [negotiations, rates] = await Promise.all([
      this.repo.findAllNegotiationsSettled(startDate, endDate, userId),
      this.repo.findAllRates(),
    ]);

    const rateMap = new Map<string, number>(rates.map(r => [r.userId, Number(r.rate)]));

    const byUser = new Map<string, { userName: string; negotiations: any[] }>();
    for (const neg of negotiations) {
      const uid = neg.createdById;
      if (!byUser.has(uid)) {
        byUser.set(uid, { userName: neg.createdBy?.name ?? 'Desconhecido', negotiations: [] });
      }
      byUser.get(uid)!.negotiations.push(neg);
    }

    return Array.from(byUser.entries()).map(([uid, { userName, negotiations: negs }]) => {
      const rate: number = rateMap.get(uid) ?? DEFAULT_COMMISSION_RATE;
      const totalRecovered: number = negs.reduce((s: number, n: any) => s + Number(n.amountRecovered ?? 0), 0);
      return {
        userId: uid,
        userName,
        totalNegotiations: negs.length,
        totalRecovered,
        commissionRate: rate,
        commission: (totalRecovered * rate) / 100,
      };
    });
  }
}
