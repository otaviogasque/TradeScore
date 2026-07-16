import { IsNotEmpty, IsNumber, IsOptional, IsString, IsUUID, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class CreatePaymentDto {
  @IsUUID()
  negotiationId: string;

  @IsOptional()
  @IsString()
  paymentPlanInstallmentId?: string;

  @IsOptional()
  @IsString()
  nome?: string;

  @IsString()
  @IsNotEmpty()
  link: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  valor: number;

  @IsOptional()
  @IsString()
  paymentMethod?: string;

  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsString()
  expiresAt?: string;
}
