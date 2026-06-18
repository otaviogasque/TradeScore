import { IsObject } from 'class-validator';

export class BulkUpsertSettingsDto {
  @IsObject()
  settings: Record<string, string>;
}
