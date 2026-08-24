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
    // Cobrança gateway=MANUAL só pode ser confirmada pelo fluxo dedicado
    // (ConfirmManualChargeUseCase), que exige comprovante validado — sem isso, um
    // ADMIN/DEV poderia confirmar o recebimento aqui sem nenhuma evidência.
    if (charge.gateway === 'MANUAL' && dto.status === 'SUCCEEDED') {
      throw new ConflictException(
        'Cobrança manual não pode ser confirmada por este endpoint — use a confirmação manual (comprovante validado).',
      );
    }
    return this.chargesRepository.registerAttempt(chargeId, {
      attemptStatus: dto.status,
      errorCode: dto.errorCode,
      errorMessage: dto.errorMessage,
      gatewayPayload: dto.gatewayPayload,
    });
  }
}
