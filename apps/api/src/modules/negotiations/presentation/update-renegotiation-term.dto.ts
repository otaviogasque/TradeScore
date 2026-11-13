import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { MAX_RECEIPT_BYTES } from '../../receipts/domain/receipt-file-rules';

// Mesmo corte barato do comprovante (CreateReceiptDto): base64 ocupa 4/3 do
// arquivo, mais o prefixo do data URI. A checagem real é validateReceiptFile.
const MAX_DATA_URI_LENGTH = Math.ceil((MAX_RECEIPT_BYTES * 4) / 3) + 200;

export class UpdateRenegotiationTermDto {
  @IsOptional()
  @IsIn(['PENDING', 'OK'])
  status?: 'PENDING' | 'OK';

  @IsOptional()
  @IsString()
  @MaxLength(MAX_DATA_URI_LENGTH, { message: `Arquivo muito grande. Máximo: ${MAX_RECEIPT_BYTES / 1024 / 1024} MB` })
  fileUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255, { message: 'Nome de arquivo muito longo' })
  fileName?: string;
}
