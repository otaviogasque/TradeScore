import { IsString, MaxLength, MinLength } from 'class-validator';

export class CreateDebtorNoteDto {
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  content: string;
}
