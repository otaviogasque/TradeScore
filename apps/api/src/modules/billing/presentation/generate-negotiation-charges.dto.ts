import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsISO8601,
  IsInt,
  IsNumber,
  Min,
  ValidateNested,
} from 'class-validator';
import { ChargeMethod } from '@prisma/client';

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
}

export class GenerateNegotiationChargesDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => NegotiationChargePlanItemDto)
  items: NegotiationChargePlanItemDto[];
}
