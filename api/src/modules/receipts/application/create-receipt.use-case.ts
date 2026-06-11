import { Injectable } from '@nestjs/common';
import { ReceiptsRepository } from '../infra/receipts.repository';
import { CreateReceiptDto } from '../presentation/receipts.dto';

@Injectable()
export class CreateReceiptUseCase {
    constructor(private readonly receiptsRepository: ReceiptsRepository) { }

    async execute(dto: CreateReceiptDto) {
        return this.receiptsRepository.create(dto);
    }
}