import { Module } from '@nestjs/common';
import { CustomersModule } from '../customers/customers.module';
import { ReceiptsController } from './presentation/receipts.controller';
import { CreateReceiptsUseCase } from './application/create-receipts.use-case';
import { ListReceiptsUseCase } from './application/list-receipts.use-case';
import { GetReceiptFileUseCase } from './application/get-receipt-file.use-case';
import { UpdateReceiptStatusUseCase } from './application/update-receipt-status.use-case';
import { ReceiptsRepository } from './infra/receipts.repository';
import { S3StorageProvider } from './infra/s3-storage.provider';

@Module({
  // CustomersRepository: escopo do OPERATOR em comprovante de parcela (receipt-scope.ts).
  imports: [CustomersModule],
  controllers: [ReceiptsController],
  providers: [CreateReceiptsUseCase, ListReceiptsUseCase, GetReceiptFileUseCase, UpdateReceiptStatusUseCase, ReceiptsRepository, S3StorageProvider],
  // S3StorageProvider exportado para o termo de renegociação (NegotiationsModule),
  // que guarda o PDF assinado no mesmo bucket privado dos comprovantes.
  exports: [ReceiptsRepository, S3StorageProvider],
})
export class ReceiptsModule {}
