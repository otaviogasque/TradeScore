import { IsString, IsNumber, IsOptional, IsDateString, IsIn, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateDebtorDto {
    @IsString()
    name: string;

    @IsString()
    cpfCnpj: string;

    @IsString()
    email: string;

    @IsString()
    phone: string;

    @IsString()
    address: string;

    @IsString()
    city: string;

    @IsString()
    state: string;

    @IsString()
    zipCode: string;

    @Type(() => Number)
    @IsNumber()
    @Min(0)
    debtAmount: number;

    @IsDateString()
    debtDate: string;

    @IsIn(['ativo', 'em_negociacao', 'acordado', 'quitado', 'inativo'])
    status: string;

    @IsOptional()
    @IsString()
    product?: string;

    @IsOptional()
    @IsString()
    tag?: string;

    @IsOptional()
    @IsString()
    country?: string;

    @IsOptional()
    @IsString()
    seller?: string;

    @IsOptional()
    @IsString()
    profession?: string;

    @IsOptional()
    @IsString()
    notes?: string;

    @IsOptional()
    @IsString()
    createdBy?: string;
}

export class UpdateDebtorDto {
    @IsOptional()
    @IsString()
    name?: string;

    @IsOptional()
    @IsString()
    email?: string;

    @IsOptional()
    @IsString()
    phone?: string;

    @IsOptional()
    @IsString()
    address?: string;

    @IsOptional()
    @IsString()
    city?: string;

    @IsOptional()
    @IsString()
    state?: string;

    @IsOptional()
    @IsString()
    zipCode?: string;

    @IsOptional()
    @Type(() => Number)
    @IsNumber()
    @Min(0)
    debtAmount?: number;

    @IsOptional()
    @IsIn(['ativo', 'em_negociacao', 'acordado', 'quitado', 'inativo'])
    status?: string;

    @IsOptional()
    @IsString()
    product?: string;

    @IsOptional()
    @IsString()
    notes?: string;
}