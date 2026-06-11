import { Injectable } from '@nestjs/common';
import { ReceiptsRepository } from '../infra/receipts.repository';

@Injectable()
export class ListReceiptsUseCase {
    constructor(private readonly receiptsRepository: ReceiptsRepository) { }

    async execute(filters?: { debtorId?: string; negotiationId?: string }) {
        return this.receiptsRepository.findAll(filters);
    }
}