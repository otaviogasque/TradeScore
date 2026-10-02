import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PaymentsRepository } from '../infra/payments.repository';
import { UpdatePaymentDto } from '../presentation/update-payment.dto';
import { toPaymentResponse } from '../domain/payments.entity';
import { NotificationsService } from '../../notifications/application/notifications.service';
import { ReceiptsRepository } from '../../receipts/infra/receipts.repository';

// Link pago por fora do gateway (o aluno transferiu, pagou no balcão): dá para
// confirmar estando pendente ou já expirado. Cancelado não volta, e pago não se
// confirma duas vezes.
const CONFIRMAVEIS = ['PENDING', 'EXPIRED'];

/**
 * Confirmação manual de pagamento de link legado.
 *
 * Mesma regra de ConfirmManualChargeUseCase: só com ao menos um comprovante
 * VALIDADO na negociação. Sem isso a confirmação é só a palavra de quem clicou —
 * e até 02/10/2026 era exatamente isso: qualquer gestor marcava "pago" sem
 * evidência, e o valor entrava no "recebido" do mês.
 */
@Injectable()
export class UpdatePaymentUseCase {
  constructor(
    private readonly paymentsRepository: PaymentsRepository,
    private readonly notificationsService: NotificationsService,
    private readonly receiptsRepository: ReceiptsRepository,
  ) {}

  async execute(id: string, _dto: UpdatePaymentDto) {
    const existing = await this.paymentsRepository.findById(id);
    if (!existing || (existing as any).deletedAt) throw new NotFoundException('Pagamento não encontrado');

    if (!CONFIRMAVEIS.includes(existing.status)) {
      throw new ConflictException(
        existing.status === 'PAID'
          ? 'Este pagamento já está confirmado.'
          : 'Link cancelado não pode ser confirmado como pago.',
      );
    }

    const validados = await this.receiptsRepository.countValidatedByNegotiation(existing.negotiationId);
    if (validados === 0) {
      throw new ConflictException(
        'É necessário validar ao menos um comprovante desta negociação antes de confirmar o pagamento.',
      );
    }

    const payment = await this.paymentsRepository.update(id, { status: 'PAID', paidAt: new Date() });
    const response = toPaymentResponse(payment);

    const valor = response.valor != null ? `R$ ${Number(response.valor).toFixed(2)}` : '';
    this.notificationsService.notifyManagers(
      'SUCCESS',
      'Pagamento confirmado',
      `Pagamento${valor ? ' de ' + valor : ''} confirmado.`,
      ['ADMIN', 'MANAGER'],
      '/payments',
    ).catch(() => {});

    return response;
  }
}
