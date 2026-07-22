import { Injectable } from '@nestjs/common';
import { FinancialTitlesRepository } from '../infra/financial-titles.repository';
import { toFinancialTitleResponse } from '../domain/financial-title.entity';

@Injectable()
export class ListDiscardedFinancialTitlesUseCase {
  constructor(private readonly financialTitlesRepository: FinancialTitlesRepository) {}

  async execute(customerId?: string) {
    const titles = await this.financialTitlesRepository.findAllDiscarded(customerId);
    return titles.map(toFinancialTitleResponse);
  }
}
