import { Injectable, NotFoundException } from '@nestjs/common';
import { FinancialTitlesRepository } from '../infra/financial-titles.repository';
import { toFinancialTitleResponse } from '../domain/financial-title.entity';

@Injectable()
export class GetFinancialTitleUseCase {
  constructor(private readonly financialTitlesRepository: FinancialTitlesRepository) {}

  async execute(id: string) {
    const title = await this.financialTitlesRepository.findById(id);
    if (!title) throw new NotFoundException('Título financeiro não encontrado');
    return toFinancialTitleResponse(title);
  }
}
