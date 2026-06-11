import { Injectable } from '@nestjs/common';
import { DebtorsRepository } from '../infra/debtors.repository';
import { UpdateDebtorDto } from '../presentation/debtors.dto';

@Injectable()
export class UpdateDebtorUseCase {
    constructor(private readonly debtorsRepository: DebtorsRepository) { }

    async execute(id: string, dto: UpdateDebtorDto) {
        return this.debtorsRepository.update(id, dto);
    }
}