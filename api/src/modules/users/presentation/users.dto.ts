import { IsEmail, IsString, MinLength, IsOptional, IsIn } from 'class-validator';

export class CreateUserDto {
    @IsString({ message: 'Nome é obrigatório' })
    name: string;

    @IsEmail({}, { message: 'Email inválido' })
    email: string;

    @IsString()
    @MinLength(6, { message: 'Senha deve ter no mínimo 6 caracteres' })
    password: string;

    @IsIn(['admin', 'gestor', 'operador'], { message: 'Role inválida' })
    role: string;

    @IsOptional()
    @IsString()
    department?: string;

    @IsOptional()
    @IsString()
    ddi?: string;

    @IsOptional()
    @IsString()
    phone?: string;
}

export class UpdateUserDto {
    @IsOptional()
    @IsString()
    name?: string;

    @IsOptional()
    @IsEmail({}, { message: 'Email inválido' })
    email?: string;

    @IsOptional()
    @IsString()
    @MinLength(6)
    password?: string;

    @IsOptional()
    @IsIn(['admin', 'gestor', 'operador'])
    role?: string;

    @IsOptional()
    @IsString()
    department?: string;

    @IsOptional()
    @IsString()
    ddi?: string;

    @IsOptional()
    @IsString()
    phone?: string;
}