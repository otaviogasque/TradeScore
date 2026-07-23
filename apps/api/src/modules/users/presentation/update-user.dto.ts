import { IsBoolean, IsEmail, IsIn, IsNotEmpty, IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';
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

  // null = remove o override e volta a usar DEFAULT_COMMISSION_PERCENTAGE
  // (ver NegotiationCompletionSideEffectsService). Só DEV/ADMIN podem setar —
  // ver checagem em UpdateUserUseCase.execute().
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  commissionRate?: number | null;
}
