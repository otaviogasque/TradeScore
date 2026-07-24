import {
  ArrayMinSize,
  IsArray,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  Validate,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { CreateInstallmentDto } from './create-installment.dto';
import { MAX_INSTALLMENT_AMOUNT, MAX_INSTALLMENTS } from '../domain/financial-title-rules';
import { InstallmentsMatchTotalsConstraint } from './installments-match-totals.validator';

export class CreateFinancialTitleDto {
  @IsUUID()
  customerId: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  costCenter?: string;

  @IsOptional()
  @IsString()
  unit?: string;

  @IsOptional()
  @IsString()
  paymentMethod?: string;

  @IsInt()
  @Min(1)
  @Max(MAX_INSTALLMENTS)
  totalInstallments: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(MAX_INSTALLMENT_AMOUNT * MAX_INSTALLMENTS)
  totalAmount?: number;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateInstallmentDto)
  @Validate(InstallmentsMatchTotalsConstraint)
  installments: CreateInstallmentDto[];
}
