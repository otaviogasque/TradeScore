import { IsNumber, IsUUID, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class UpdateCommissionRateDto {
  @IsUUID()
  userId: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  rate: number;
}
