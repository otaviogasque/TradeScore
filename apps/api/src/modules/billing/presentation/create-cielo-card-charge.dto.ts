import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  ValidateNested,
} from 'class-validator';

const CIELO_BRANDS = [
  'Visa',
  'Master',
  'Amex',
  'Elo',
  'Aura',
  'JCB',
  'Diners',
  'Discover',
  'Hipercard',
] as const;

export class CieloCardDataDto {
  @IsString()
  number: string;

  @IsString()
  holder: string;

  // Formato MM/AAAA, ex.: "12/2030"
  @IsString()
  expirationDate: string;

  @IsString()
  securityCode: string;

  @IsIn(CIELO_BRANDS)
  brand: (typeof CIELO_BRANDS)[number];
}

export class CreateCieloCardChargeDto {
  @IsUUID()
  negotiationId: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0.01)
  amount: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  installments?: number;

  @IsOptional()
  @IsString()
  description?: string;

  @ValidateNested()
  @Type(() => CieloCardDataDto)
  card: CieloCardDataDto;
}
