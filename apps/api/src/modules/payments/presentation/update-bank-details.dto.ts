import { IsOptional, IsString, MaxLength } from 'class-validator';

// Só os dados bancários. String vazia apaga o campo.
export class UpdateBankDetailsDto {
  @IsOptional()
  @IsString()
  @MaxLength(255)
  bankName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  bankAgency?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  bankAccount?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  pixKey?: string;
}
