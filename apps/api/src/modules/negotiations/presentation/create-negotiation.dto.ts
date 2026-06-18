import { IsInt, IsNumber, IsOptional, IsString, IsUUID, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateNegotiationDto {
  @IsUUID()
  debtorId: string;

  @IsOptional()
  @IsString()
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
  discountPercent?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  installments?: number;

  @IsOptional()
  @IsString()
  notes?: string;
}
