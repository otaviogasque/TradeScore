import { Injectable } from '@nestjs/common';
import { ReceiptsRepository } from '../infra/receipts.repository';
import { CreateReceiptDto } from '../presentation/create-receipt.dto';
import { toReceiptResponse } from '../domain/receipts.entity';

@Injectable()
export class CreateReceiptsUseCase {
  constructor(private readonly receiptsRepository: ReceiptsRepository) {}

  async execute(dto: CreateReceiptDto) {
    const receipt = await this.receiptsRepository.create(dto);
    return toReceiptResponse(receipt);
  }
}
