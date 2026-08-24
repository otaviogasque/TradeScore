import { IsOptional, IsString, MaxLength } from 'class-validator';

/**
 * Todos os campos são opcionais: endereço de cobrança chega incompleto com
 * frequência (só cidade/país no caso de cliente estrangeiro), e recusar um cadastro
 * parcial faria o operador inventar dado para conseguir salvar.
 *
 * `isPrimary` NÃO entra aqui de propósito — a promoção tem rota própria
 * (`PATCH .../primary`), porque envolve despromover o anterior na mesma transação.
 */
export class AddressDto {
  @IsOptional()
  @IsString()
  @MaxLength(60)
  label?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  street?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  number?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  complement?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  district?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  city?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  state?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  zipCode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  country?: string;
}
