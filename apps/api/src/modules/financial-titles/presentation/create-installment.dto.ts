import { IsInt, IsNumber, IsString, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { MAX_INSTALLMENT_AMOUNT, MAX_INSTALLMENTS } from '../domain/financial-title-rules';

export class CreateInstallmentDto {
  @IsInt()
  @Min(1)
  @Max(MAX_INSTALLMENTS)
  sequenceNumber: number;

  @IsString()
  dueDate: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(MAX_INSTALLMENT_AMOUNT)
  amount: number;
}
