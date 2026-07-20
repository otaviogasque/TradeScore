import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { FinancialTitlesRepository } from '../infra/financial-titles.repository';
import { UpdateFinancialTitleDto } from '../presentation/update-financial-title.dto';
import { toFinancialTitleResponse } from '../domain/financial-title.entity';

@Injectable()
export class UpdateFinancialTitleUseCase {
  constructor(private readonly financialTitlesRepository: FinancialTitlesRepository) {}

  async execute(id: string, dto: UpdateFinancialTitleDto) {
    const title = await this.financialTitlesRepository.findById(id);
    if (!title) throw new NotFoundException('Título não encontrado');

    for (const update of dto.installments ?? []) {
      const installment = title.installments.find((i) => i.id === update.id);
      if (!installment) throw new NotFoundException(`Parcela ${update.id} não encontrada neste título`);
      if (installment.status === 'PAID') {
        throw new BadRequestException(`A parcela ${installment.sequenceNumber} já foi paga e não pode ser editada`);
      }
    }

    const updated = await this.financialTitlesRepository.update(id, {
      description: dto.description,
      installments: dto.installments?.map((i) => ({
        id: i.id,
        dueDate: i.dueDate ? new Date(i.dueDate) : undefined,
        amount: i.amount,
      })),
    });

    return toFinancialTitleResponse(updated);
  }
}
