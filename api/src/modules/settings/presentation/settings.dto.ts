import { IsOptional, IsString, IsBoolean, IsNumber } from 'class-validator';

export class UpdateSettingsDto {
    @IsOptional()
    @IsString()
    systemName?: string;

    @IsOptional()
    @IsNumber()
    maxDiscountPercent?: number;

    @IsOptional()
    @IsBoolean()
    allowManualApproval?: boolean;

    @IsOptional()
    @IsString()
    defaultCurrency?: string;

    @IsOptional()
    @IsNumber()
    sessionTimeoutMinutes?: number;
}