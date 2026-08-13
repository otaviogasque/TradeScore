import { ArrayMinSize, IsArray, IsIn, IsInt, IsNumber, IsOptional, IsString, IsUUID, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateNegotiationDto {
  @IsUUID()
  customerId: string;

  @IsOptional()
  @IsString()
  @IsIn(['pendente', 'em_andamento', 'acordado', 'cancelado', 'concluido'])
  status?: string;

  // Parcelas (Installment) que esta negociação está cobrindo — originalAmount é
  // calculado no backend a partir delas, não recebido do cliente.
  @IsArray()
  @ArrayMinSize(1)
  @IsUUID('4', { each: true })
  installmentIds: string[];

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  proposedAmount: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  discountAmount?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  discountPercent?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  plannedInstallments?: number;

  @IsOptional()
  @IsString()
  notes?: string;

  // Campanha com condição especial de desconto (ver CreateNegotiationsUseCase) —
  // quando informada, seu maxDiscountPercent substitui o teto global de
  // Settings na decisão de aprovação automática de desconto.
  @IsOptional()
  @IsUUID()
  campaignId?: string;
}
