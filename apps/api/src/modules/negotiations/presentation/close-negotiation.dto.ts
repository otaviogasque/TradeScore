import { IsOptional, IsString } from 'class-validator';

export class CloseNegotiationDto {
  @IsOptional()
  @IsString()
  reason?: string;
}
