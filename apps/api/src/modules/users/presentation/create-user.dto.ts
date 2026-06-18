import { IsEmail, IsIn, IsNotEmpty, IsOptional, IsString, MinLength } from 'class-validator';
import { FrontendRole } from '../domain/users.entity';

const VALID_ROLES: FrontendRole[] = ['admin', 'gestor', 'operador'];

export class CreateUserDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsEmail({}, { message: 'Email inválido' })
  email: string;

  @IsString()
  @MinLength(6)
  password: string;

  @IsIn(VALID_ROLES)
  role: FrontendRole;

  @IsOptional()
  @IsString()
  department?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  ddi?: string;
}
