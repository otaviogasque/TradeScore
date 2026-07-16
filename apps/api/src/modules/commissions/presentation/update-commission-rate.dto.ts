import { IsNumber, IsString, Max, Min, MinLength } from 'class-validator';
import { Type } from 'class-transformer';

export class UpsertCommissionRuleDto {
  @IsString()
  @MinLength(1)
  paymentMethod: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  percentage: number;
}
