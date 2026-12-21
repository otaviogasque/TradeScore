import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

/**
 * Corpo de POST /auth/session-login. Antes era um tipo inline
 * (`{ idToken: string }`), que o ValidationPipe não valida: qualquer valor —
 * objeto, número, string de megabytes — seguia direto para a API do Firebase.
 * Auditoria de segurança de 21/12/2026.
 */
export class SessionLoginDto {
  @IsString()
  @IsNotEmpty()
  // Um ID token do Firebase tem ~1–2 KB; 8 KB dá folga para claims customizadas.
  @MaxLength(8192)
  idToken: string;
}
