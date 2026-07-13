import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { ChargesRepository } from '../infra/charges.repository';
import { canRegisterAttempt } from '../domain/charge-rules';
import { RegisterPaymentAttemptDto } from '../presentation/register-payment-attempt.dto';

@Injectable()
export class RegisterPaymentAttemptUseCase {
  constructor(private readonly chargesRepository: ChargesRepository) {}

  async execute(chargeId: string, dto: RegisterPaymentAttemptDto) {
    const charge = await this.chargesRepository.findById(chargeId);
    if (!charge) {
      throw new NotFoundException(`Cobrança com ID ${chargeId} não encontrada`);
    }
    if (!canRegisterAttempt(charge.status)) {
      throw new ConflictException('Esta cobrança já está em um estado final e não aceita novas tentativas.');
    }
    return this.chargesRepository.registerAttempt(chargeId, {
      attemptStatus: dto.status,
      errorCode: dto.errorCode,
      errorMessage: dto.errorMessage,
      gatewayPayload: dto.gatewayPayload,
    });
  }
}
