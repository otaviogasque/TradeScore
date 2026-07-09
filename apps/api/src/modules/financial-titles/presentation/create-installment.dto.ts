import { IsInt, IsNumber, IsString, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateInstallmentDto {
  @IsInt()
  @Min(1)
  sequenceNumber: number;

  @IsString()
  dueDate: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  amount: number;
}
