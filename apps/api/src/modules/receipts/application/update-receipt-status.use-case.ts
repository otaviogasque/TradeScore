import { Injectable, Optional } from '@nestjs/common';
import { RenegotiationEventsService } from '../../../shared/events/renegotiation-events.service';
import { ReceiptsRepository } from '../infra/receipts.repository';
import { RECEIPT_STATUS_TO_PRISMA, toReceiptResponse } from '../domain/receipts.entity';
import { InvalidOperationException, ResourceNotFoundException } from '../../../shared/exceptions/app.exceptions';

@Injectable()
export class UpdateReceiptStatusUseCase {
  constructor(
    private readonly receiptsRepository: ReceiptsRepository,
    // Opcional só para os specs que constroem o caso de uso na mão.
    @Optional() private readonly renegotiationEvents?: RenegotiationEventsService,
  ) {}

  async execute(id: string, status: string) {
    const prismaStatus = RECEIPT_STATUS_TO_PRISMA[status] ?? status;

    // Comprovante de PARCELA: validar é dar baixa nela (vira PAID na mesma
    // transação). Depois de validado não volta atrás por aqui — a parcela já
    // saiu da dívida; desfazer isso não é uma troca de status de comprovante.
    const current = await this.receiptsRepository.findById(id);
    if (!current) throw new ResourceNotFoundException('Comprovante', id);
    const installmentId = (current as any).installmentId as string | null | undefined;
    if (installmentId) {
      if (current.status === 'VALIDATED') {
        throw new InvalidOperationException('Este comprovante já foi validado e a parcela já foi dada como paga.');
      }
      if (prismaStatus === 'VALIDATED') {
        const validated = await this.receiptsRepository.validateInstallmentReceipt(id, installmentId);
        return toReceiptResponse(validated);
      }
    }

    const receipt = await this.receiptsRepository.updateStatus(id, prismaStatus);
    // Comprovante de negociação validado pode ser o da entrada da renegociação:
    // com o termo OK, libera os boletos futuros (ReleaseDeferredBoletosService).
    const negotiationId = (current as any).negotiationId as string | null | undefined;
    if (prismaStatus === 'VALIDATED' && negotiationId) {
      await this.renegotiationEvents?.emitReceiptValidated(negotiationId);
    }
    return toReceiptResponse(receipt);
  }
}
