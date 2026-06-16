import { Injectable } from '@nestjs/common';
import { ReportsRepository } from '../infra/reports.repository';
import { toNumber } from '../domain/reports.entity';
import { DEBTOR_STATUS_FROM_PRISMA } from '../../debtors/domain/debtors.entity';
import { NEGOTIATION_STATUS_FROM_PRISMA } from '../../negotiations/domain/negotiations.entity';

@Injectable()
export class CreateReportsUseCase {
  constructor(private readonly reportsRepository: ReportsRepository) {}

  async getSummary() {
    const data = await this.reportsRepository.getSummary();
    return {
      ...data,
      amountRecovered: toNumber(data.amountRecovered),
      totalProposed: toNumber(data.totalProposed),
    };
  }

  async getDebtorsByStatus() {
    const data = await this.reportsRepository.getDebtorsByStatus();
    return data.map((d) => ({
      status: DEBTOR_STATUS_FROM_PRISMA[d.status] ?? d.status,
      count: d.count,
    }));
  }

  async getNegotiationsByStatus() {
    const data = await this.reportsRepository.getNegotiationsByStatus();
    return data.map((d) => ({
      status: NEGOTIATION_STATUS_FROM_PRISMA[d.status] ?? d.status,
      count: d.count,
      proposedAmount: toNumber(d.proposedAmount),
      amountRecovered: toNumber(d.amountRecovered),
    }));
  }

  async getNegotiationsByPeriod(startDate: string, endDate: string) {
    const data = await this.reportsRepository.getNegotiationsByPeriod(
      new Date(startDate),
      new Date(endDate),
    );
    return data.map((d) => ({
      ...d,
      status: NEGOTIATION_STATUS_FROM_PRISMA[d.status] ?? d.status,
      proposedAmount: toNumber(d.proposedAmount),
      amountRecovered: toNumber(d.amountRecovered),
    }));
  }
}
