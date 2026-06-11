import { Module } from '@nestjs/common';
import { ReceiptsController } from './presentation/receipts.controller';
import { CreateReceiptUseCase } from './application/create-receipt.use-case';
import { ListReceiptsUseCase } from './application/list-receipts.use-case';
import { GetReceiptUseCase } from './application/get-receipt.use-case';
import { ReceiptsRepository } from './infra/receipts.repository';

@Module({
    controllers: [ReceiptsController],
    providers: [
        CreateReceiptUseCase,
        ListReceiptsUseCase,
        GetReceiptUseCase,
        ReceiptsRepository,
    ],
    exports: [ReceiptsRepository],
})
export class ReceiptsModule { }