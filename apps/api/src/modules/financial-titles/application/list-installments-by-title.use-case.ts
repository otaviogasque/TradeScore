import { Injectable } from '@nestjs/common';
import { FinancialTitlesRepository } from '../infra/financial-titles.repository';
import { toInstallmentResponse } from '../domain/installment.entity';

@Injectable()
export class ListInstallmentsByTitleUseCase {
  constructor(private readonly financialTitlesRepository: FinancialTitlesRepository) {}

  async execute(financialTitleId: string) {
    const installments = await this.financialTitlesRepository.findInstallmentsByTitle(financialTitleId);
    return installments.map(toInstallmentResponse);
  }
}
