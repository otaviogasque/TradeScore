import { IsEnum, IsOptional } from 'class-validator';
import { SyncRunType } from '@prisma/client';

export class TriggerSyncDto {
  @IsOptional()
  @IsEnum(SyncRunType)
  type?: SyncRunType;
}
