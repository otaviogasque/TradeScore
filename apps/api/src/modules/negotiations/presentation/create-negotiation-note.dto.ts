import { IsString, MinLength } from 'class-validator';

export class CreateNegotiationNoteDto {
  @IsString()
  @MinLength(1)
  content: string;
}
