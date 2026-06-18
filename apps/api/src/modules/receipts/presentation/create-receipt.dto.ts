import { IsNotEmpty, IsString, IsUUID } from 'class-validator';

export class CreateReceiptDto {
  @IsUUID()
  negotiationId: string;

  @IsString()
  @IsNotEmpty()
  fileUrl: string;

  @IsString()
  @IsNotEmpty()
  fileName: string;
}
