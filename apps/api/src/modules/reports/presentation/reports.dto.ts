import { IsDateString, IsOptional } from 'class-validator';

export class ReportPeriodDto {
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @IsOptional()
  @IsDateString()
  endDate?: string;
}
