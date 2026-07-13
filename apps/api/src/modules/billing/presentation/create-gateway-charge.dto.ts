import { IsISO8601, IsNumber, IsOptional, IsString, IsUUID, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateGatewayChargeDto {
  @IsUUID()
  negotiationId: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0.01)
  amount: number;

  @IsISO8601()
  dueDate: string;

  @IsOptional()
  @IsString()
  description?: string;
}
