import { IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class CreateGuideSectionDto {
  @IsString()
  @MinLength(3, { message: 'O título da seção precisa de ao menos 3 caracteres' })
  @MaxLength(120)
  title: string;

  /// Grupo do índice em que a seção entra. Texto livre de propósito: os grupos
  /// vivem no template ("Começando", "O trabalho do dia"…) e a API não deve ter
  /// uma segunda lista deles para sair de sincronia. A tela oferece os que existem.
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  groupName: string;

  @IsString()
  @MaxLength(20)
  @Matches(/^[\d.]+$/, { message: 'baseVersion deve ser algo como "1.3"' })
  baseVersion: string;
}
