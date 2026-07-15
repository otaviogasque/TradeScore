import { Type } from 'class-transformer';
import { IsInt, IsNumber, IsOptional, IsString, IsUUID, Min } from 'class-validator';

export class CreatePendingCieloCardChargeDto {
  @IsUUID()
  negotiationId: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0.01)
  amount: number;

  // Definido pelo operador ao criar a cobrança — o cliente final não escolhe
  // parcelas no link público, só preenche o cartão (mesmo modelo do Asaas).
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  installments?: number;

  @IsOptional()
  @IsString()
  description?: string;
}
