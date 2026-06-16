import { IsNotEmpty, IsObject, IsString } from 'class-validator';

export class UpsertSettingDto {
  @IsString()
  @IsNotEmpty()
  value: string;
}

export class BulkUpsertSettingsDto {
  @IsObject()
  settings: Record<string, string>;
}
