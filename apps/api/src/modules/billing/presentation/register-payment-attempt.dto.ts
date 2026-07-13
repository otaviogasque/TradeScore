import { IsEnum, IsObject, IsOptional, IsString } from 'class-validator';
import { PaymentAttemptStatus, Prisma } from '@prisma/client';

export class RegisterPaymentAttemptDto {
  @IsEnum(PaymentAttemptStatus)
  status: PaymentAttemptStatus;

  @IsOptional()
  @IsString()
  errorCode?: string;

  @IsOptional()
  @IsString()
  errorMessage?: string;

  @IsOptional()
  @IsObject()
  gatewayPayload?: Prisma.InputJsonObject;
}
