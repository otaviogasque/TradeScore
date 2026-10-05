import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsInt, IsNumber, IsOptional, IsString, IsUUID, Max, Min, ValidateNested } from 'class-validator';

export class CommissionTierDto {
  // null = última faixa, sem limite de dias ("mais de 1 ano").
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(36500)
  maxDays: number | null;

  @IsNumber()
  @Min(0)
  @Max(100)
  percent: number;
}

export class CommissionConfigDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => CommissionTierDto)
  tiers: CommissionTierDto[];

  @IsOptional()
  @IsString()
  @IsUUID()
  partnerUserId: string | null;

  @IsNumber()
  @Min(0)
  @Max(100)
  negotiatorShare: number;
}
