import { IsEnum, IsISO8601, IsNumber, IsObject, IsOptional, IsString, IsUUID, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { ChargeMethod, PaymentGateway, Prisma } from '@prisma/client';

export class CreateChargeDto {
  @IsUUID()
  negotiationId: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0.01)
  amount: number;

  @IsEnum(ChargeMethod)
  method: ChargeMethod;

  @IsISO8601()
  dueDate: string;

  @IsOptional()
  @IsString()
  currency?: string;

  @IsOptional()
  @IsEnum(PaymentGateway)
  gateway?: PaymentGateway;

  @IsOptional()
  @IsString()
  pixCopyPaste?: string;

  @IsOptional()
  @IsString()
  pixQrCode?: string;

  @IsOptional()
  @IsString()
  boletoUrl?: string;

  @IsOptional()
  @IsString()
  checkoutUrl?: string;

  @IsOptional()
  @IsObject()
  metadata?: Prisma.InputJsonObject;
}
