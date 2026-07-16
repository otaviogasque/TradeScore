import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsISO8601,
  IsInt,
  IsNumber,
  IsOptional,
  Min,
  ValidateNested,
} from 'class-validator';
import { ChargeMethod, PaymentGateway } from '@prisma/client';

export class NegotiationChargePlanItemDto {
  @IsEnum(ChargeMethod)
  method: ChargeMethod;

  @Type(() => Number)
  @IsNumber()
  @Min(0.01)
  totalValue: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  installments: number = 1;

  @IsISO8601()
  firstDueDate: string;

  // Opcional — ausente/omitido preserva o comportamento já existente (Asaas via
  // PAYMENT_GATEWAY_ADAPTER). Só method=CREDIT_CARD + gateway=CIELO tem um caminho
  // próprio hoje (ver GenerateNegotiationChargesUseCase); qualquer outra combinação
  // é ignorada e cai no comportamento padrão.
  @IsOptional()
  @IsEnum(PaymentGateway)
  gateway?: PaymentGateway;
}

export class GenerateNegotiationChargesDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => NegotiationChargePlanItemDto)
  items: NegotiationChargePlanItemDto[];
}
