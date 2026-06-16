import { Injectable } from '@nestjs/common';
import { ReceiptsRepository } from '../infra/receipts.repository';
import { toReceiptResponse } from '../domain/receipts.entity';

@Injectable()
export class ListReceiptsUseCase {
  constructor(private readonly receiptsRepository: ReceiptsRepository) {}

  async execute(negotiationId?: string, status?: string) {
    const receipts = await this.receiptsRepository.findAll(negotiationId, status);
    return receipts.map(toReceiptResponse);
  }
}
