import { Module } from '@nestjs/common';
import { ReceiptsController } from './presentation/receipts.controller';
import { CreateReceiptsUseCase } from './application/create-receipts.use-case';
import { ListReceiptsUseCase } from './application/list-receipts.use-case';
import { UpdateReceiptStatusUseCase } from './application/update-receipt-status.use-case';
import { ReceiptsRepository } from './infra/receipts.repository';

@Module({
  controllers: [ReceiptsController],
  providers: [CreateReceiptsUseCase, ListReceiptsUseCase, UpdateReceiptStatusUseCase, ReceiptsRepository],
  exports: [ReceiptsRepository],
})
export class ReceiptsModule {}
