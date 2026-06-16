import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreateAuditDto {
  @IsString()
  @IsNotEmpty()
  action: string;

  @IsString()
  @IsNotEmpty()
  module: string;

  @IsOptional()
  @IsString()
  entityId?: string;

  @IsOptional()
  @IsString()
  details?: string;
}
