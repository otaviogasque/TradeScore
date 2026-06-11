import { IsOptional, IsString, IsDateString } from 'class-validator';

export class ReportsFilterDto {
    @IsOptional()
    @IsString()
    module?: string;

    @IsOptional()
    @IsDateString()
    startDate?: string;

    @IsOptional()
    @IsDateString()
    endDate?: string;
}