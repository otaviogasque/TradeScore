import { IsIn, IsInt, IsNumber, IsOptional, IsString, IsUUID, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateNegotiationDto {
  @IsUUID()
  customerId: string;

  @IsOptional()
  @IsString()
  @IsIn(['pendente', 'em_andamento', 'acordado', 'cancelado', 'concluido'])
  status?: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  originalAmount: number;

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
}
