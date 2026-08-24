import { IsString, MaxLength, MinLength } from 'class-validator';

export class BlacklistCustomerDto {
  /// Obrigatório: blacklist sem motivo é indistinguível de erro de operação, e
  /// quem for revisar meses depois não tem como saber se ainda vale.
  @IsString()
  @MinLength(5, { message: 'Descreva o motivo da blacklist (mínimo 5 caracteres)' })
  @MaxLength(500)
  reason: string;
}
