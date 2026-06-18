import { IsNotEmpty, IsString } from 'class-validator';

export class UpdateReceiptStatusDto {
  @IsString()
  @IsNotEmpty()
  status: string;
}
