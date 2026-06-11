import { IsString, IsOptional, IsIn } from 'class-validator';

export class CreateNotificationDto {
    @IsString()
    userId: string;

    @IsString()
    title: string;

    @IsString()
    message: string;

    @IsOptional()
    @IsIn(['info', 'warning', 'error', 'success'])
    type?: string;

    @IsOptional()
    @IsString()
    entityId?: string;
}