import { IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { MAX_RECEIPT_BYTES } from '../domain/receipt-file-rules';
import { OBSERVACAO_MAX, OBSERVACAO_MAX_MESSAGE, TrimObservacao } from '../../../shared/utils/observacao';

// Corte barato por comprimento do texto, antes de qualquer decodificação: base64
// ocupa 4/3 do arquivo, mais o prefixo do data URI. A validação de verdade —
// extensão, tipo, tamanho exato e conteúdo — está em receipt-file-rules.ts.
const MAX_DATA_URI_LENGTH = Math.ceil((MAX_RECEIPT_BYTES * 4) / 3) + 200;

// Alvo do comprovante: uma negociação (fluxo de cobrança) OU uma parcela original
// já paga por fora. Exatamente um dos dois — conferido em CreateReceiptsUseCase
// (e por CHECK no banco).
export class CreateReceiptDto {
  @IsOptional()
  @IsUUID()
  negotiationId?: string;

  @IsOptional()
  @IsUUID()
  installmentId?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_DATA_URI_LENGTH, { message: `Arquivo muito grande. Máximo: ${MAX_RECEIPT_BYTES / 1024 / 1024} MB` })
  fileUrl: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(255, { message: 'Nome de arquivo muito longo' })
  fileName: string;

  // Observação de quem envia (abatimento, pagamento parcial...), para quem valida.
  // Só espaços = sem observação.
  @IsOptional()
  @IsString()
  @TrimObservacao()
  @MaxLength(OBSERVACAO_MAX, { message: OBSERVACAO_MAX_MESSAGE })
  notes?: string;
}
