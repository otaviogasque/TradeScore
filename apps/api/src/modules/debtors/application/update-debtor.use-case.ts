import { Injectable, NotFoundException } from '@nestjs/common';
import { DebtorsRepository } from '../infra/debtors.repository';
import { UpdateDebtorDto } from '../presentation/update-debtor.dto';
import { DEBTOR_STATUS_TO_PRISMA, toDebtorResponse } from '../domain/debtors.entity';

@Injectable()
export class UpdateDebtorUseCase {
  constructor(private readonly debtorsRepository: DebtorsRepository) {}

  async execute(id: string, dto: UpdateDebtorDto) {
    const existing = await this.debtorsRepository.findById(id);
    if (!existing) throw new NotFoundException('Devedor não encontrado');

    const data: any = { ...dto };
    if (dto.status) data.status = DEBTOR_STATUS_TO_PRISMA[dto.status] ?? dto.status;
    if (dto.debtDate) data.debtDate = new Date(dto.debtDate);
    if (dto.purchaseDate) data.purchaseDate = new Date(dto.purchaseDate);
    if (dto.defaultStartDate) data.defaultStartDate = new Date(dto.defaultStartDate);

    const debtor = await this.debtorsRepository.update(id, data);
    return toDebtorResponse(debtor);
  }
}
