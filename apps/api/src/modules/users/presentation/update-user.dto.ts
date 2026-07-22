import { IsBoolean, IsEmail, IsIn, IsNotEmpty, IsOptional, IsString, MinLength } from 'class-validator';
import { FrontendRole } from '../domain/users.entity';

// 'dev' é aceito aqui, mas só DEV pode de fato atribuí-lo — ver a checagem em
// UpdateUserUseCase.execute(), que recebe o papel de quem está chamando.
// Precisa existir pra permitir o próprio DEV alternar entre papéis pra testar
// o sistema e depois voltar a ser DEV, sem precisar de um script manual.
const VALID_ROLES: FrontendRole[] = ['admin', 'gestor', 'operador', 'dev'];

export class UpdateUserDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  name?: string;

  @IsOptional()
  @IsEmail({}, { message: 'Email inválido' })
  email?: string;

  @IsOptional()
  @IsString()
  @MinLength(8, { message: 'Senha deve ter no mínimo 8 caracteres' })
  password?: string;

  @IsOptional()
  @IsIn(VALID_ROLES)
  role?: FrontendRole;

  @IsOptional()
  @IsString()
  department?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  ddi?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
