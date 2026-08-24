import { IsString, MaxLength, MinLength } from 'class-validator';

export class RenameGuideSectionDto {
  @IsString()
  @MinLength(3, { message: 'O título da seção precisa de ao menos 3 caracteres' })
  @MaxLength(120)
  title: string;
}
