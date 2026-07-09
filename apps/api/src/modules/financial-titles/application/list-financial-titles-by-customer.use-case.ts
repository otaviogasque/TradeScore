import { Injectable } from '@nestjs/common';
import { FinancialTitlesRepository } from '../infra/financial-titles.repository';
import { toFinancialTitleResponse } from '../domain/financial-title.entity';

@Injectable()
export class ListFinancialTitlesByCustomerUseCase {
  constructor(private readonly financialTitlesRepository: FinancialTitlesRepository) {}

  async execute(customerId: string) {
    const titles = await this.financialTitlesRepository.findByCustomer(customerId);
    return titles.map(toFinancialTitleResponse);
  }
}
