import { IsNotEmpty, IsString, IsUUID, Matches, MaxLength } from 'class-validator';

const ALLOWED_MIME_TYPES = ['data:image/jpeg', 'data:image/png', 'data:application/pdf', 'data:application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
const MAX_BASE64_LENGTH = 10 * 1024 * 1024; // ~7.5MB de arquivo real

export class CreateReceiptDto {
  @IsUUID()
  negotiationId: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_BASE64_LENGTH, { message: 'Arquivo muito grande. Máximo permitido: 7.5MB' })
  @Matches(
    new RegExp(`^(${ALLOWED_MIME_TYPES.join('|').replace(/\//g, '\\/')});base64,`),
    { message: 'Tipo de arquivo inválido. Permitido: JPEG, PNG, PDF, DOCX' },
  )
  fileUrl: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(255, { message: 'Nome de arquivo muito longo' })
  fileName: string;
}
