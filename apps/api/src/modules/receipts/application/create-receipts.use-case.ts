import { Injectable } from '@nestjs/common';
import { ReceiptsRepository } from '../infra/receipts.repository';
import { CreateReceiptDto } from '../presentation/create-receipt.dto';
import { toReceiptResponse } from '../domain/receipts.entity';

@Injectable()
export class CreateReceiptsUseCase {
  constructor(private readonly receiptsRepository: ReceiptsRepository) {}

  async execute(dto: CreateReceiptDto) {
    const mimeType = dto.fileUrl.split(';')[0].replace('data:', '');
    const receipt = await this.receiptsRepository.create({ ...dto, mimeType });
    return toReceiptResponse(receipt);
  }
}
