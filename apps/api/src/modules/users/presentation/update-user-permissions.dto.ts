import { IsBoolean, IsOptional } from 'class-validator';

// Uma chave ausente aqui não mexe no valor atual dessa chave — ver
// UpdateUserPermissionsUseCase (merge, não substituição total).
export class UpdateUserPermissionsDto {
  @IsOptional()
  @IsBoolean()
  create_negotiation?: boolean;

  @IsOptional()
  @IsBoolean()
  generate_links?: boolean;

  @IsOptional()
  @IsBoolean()
  mark_adimplente?: boolean;

  @IsOptional()
  @IsBoolean()
  delete_negotiation?: boolean;

  @IsOptional()
  @IsBoolean()
  manage_users?: boolean;

  @IsOptional()
  @IsBoolean()
  view_reports?: boolean;
}
