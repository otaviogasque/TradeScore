import { Injectable, NotFoundException } from '@nestjs/common';
import { FinancialTitlesRepository } from '../infra/financial-titles.repository';
import { toFinancialTitleResponse } from '../domain/financial-title.entity';

// Traz de volta um título descartado (soft-delete reversível) — idempotente:
// restaurar um título que já não está descartado não é um erro, só um no-op.
@Injectable()
export class RestoreFinancialTitleUseCase {
  constructor(private readonly financialTitlesRepository: FinancialTitlesRepository) {}

  async execute(id: string) {
    const existing = await this.financialTitlesRepository.findByIdIncludingDeleted(id);
    if (!existing) throw new NotFoundException('Título não encontrado');

    const restored = await this.financialTitlesRepository.restore(id);
    return toFinancialTitleResponse(restored);
  }
}
