import { Injectable } from '@nestjs/common';
import { ReportsRepository } from '../infra/reports.repository';
import { toNumber } from '../domain/reports.entity';

@Injectable()
export class GetReportSummaryUseCase {
  constructor(private readonly reportsRepository: ReportsRepository) {}

  async execute(userId: string) {
    const data = await this.reportsRepository.getSummary();
    const summary = {
      ...data,
      amountRecovered: toNumber(data.amountRecovered),
      totalProposed: toNumber(data.totalProposed),
    };

    await this.reportsRepository.create({
      type: 'SUMMARY',
      generatedBy: userId,
      data: summary,
    });

    return summary;
  }
}
