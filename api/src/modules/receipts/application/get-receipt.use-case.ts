import { Injectable, NotFoundException } from '@nestjs/common';
import { ReceiptsRepository } from '../infra/receipts.repository';

@Injectable()
export class GetReceiptUseCase {
    constructor(private readonly receiptsRepository: ReceiptsRepository) { }

    async execute(id: string) {
        const receipt = await this.receiptsRepository.findById(id);
        if (!receipt) {
            throw new NotFoundException('Comprovante não encontrado');
        }
        return receipt;
    }
}