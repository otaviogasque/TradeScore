import { Injectable, NotFoundException } from '@nestjs/common';
import { FinancialTitlesRepository } from '../infra/financial-titles.repository';

@Injectable()
export class DeleteFinancialTitleUseCase {
  constructor(private readonly financialTitlesRepository: FinancialTitlesRepository) {}

  async execute(id: string): Promise<void> {
    const existing = await this.financialTitlesRepository.findById(id);
    if (!existing) throw new NotFoundException('Título não encontrado');
    await this.financialTitlesRepository.softDelete(id);
  }
}
