import { IsBoolean, IsEnum, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { PaymentGateway, InstallmentDateRule } from '@prisma/client';

export class CreatePaymentMethodDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsString()
  @IsNotEmpty()
  type: string;

  @IsString()
  @IsNotEmpty()
  method: string;

  // Só relevante quando method="cartao_credito" — ver comentário no schema.prisma.
  @IsOptional()
  @IsEnum(PaymentGateway)
  gateway?: PaymentGateway;

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @IsOptional()
  @IsBoolean()
  isInstantPayment?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  maxInstallments?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  minInstallmentValue?: number;

  @IsOptional()
  @IsString()
  exclusiveToCountry?: string;

  @IsOptional()
  @IsString()
  bankName?: string;

  @IsOptional()
  @IsString()
  bankAccount?: string;

  @IsOptional()
  @IsString()
  bankAgency?: string;

  @IsOptional()
  @IsString()
  pixKey?: string;

  // Integração com o sistema financeiro (Tradestars Admin) — ver comentário no
  // schema.prisma.
  @IsOptional()
  @IsString()
  externalAccount?: string;

  @IsOptional()
  @IsString()
  externalSubCategory?: string;

  @IsOptional()
  @IsString()
  externalTypePayment?: string;

  @IsOptional()
  @IsEnum(InstallmentDateRule)
  installmentDateRule?: InstallmentDateRule;
}
