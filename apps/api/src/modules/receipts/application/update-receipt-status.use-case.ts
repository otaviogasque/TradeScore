import { Injectable } from '@nestjs/common';
import { ReceiptsRepository } from '../infra/receipts.repository';
import { RECEIPT_STATUS_TO_PRISMA, toReceiptResponse } from '../domain/receipts.entity';

@Injectable()
export class UpdateReceiptStatusUseCase {
  constructor(private readonly receiptsRepository: ReceiptsRepository) {}

  async execute(id: string, status: string) {
    const prismaStatus = RECEIPT_STATUS_TO_PRISMA[status] ?? status;
    const receipt = await this.receiptsRepository.updateStatus(id, prismaStatus);
    return toReceiptResponse(receipt);
  }
}
