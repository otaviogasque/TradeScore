import { Injectable, Logger } from '@nestjs/common';
import { NotificationsService } from '../../notifications/application/notifications.service';
import { CommissionsRepository } from '../../commissions/infra/commissions.repository';
import { DEFAULT_COMMISSION_PERCENTAGE } from '../../commissions/domain/commission.entity';
import { UsersRepository } from '../../users/infra/users.repository';
import { NegotiationsRepository } from '../infra/negotiations.repository';
import { EnqueueNegotiationStatusUseCase } from '../../bigquery-writeback/application/enqueue-negotiation-status.use-case';

type CompletionEvent = 'acordado' | 'concluido';

const EVENT_COPY: Record<CompletionEvent, { title: string; verb: string }> = {
  acordado: { title: 'Acordo fechado', verb: 'chegou a um acordo' },
  concluido: { title: 'Negociação concluída', verb: 'foi concluída' },
};

// Efeitos colaterais best-effort (nunca bloqueiam o fluxo principal) de quando uma
// negociação fecha um acordo ou termina de ser paga: notificar gestores e lançar a
// comissão de quem negociou. Centralizado aqui porque hoje isso é disparado de
// vários pontos (update manual, aprovação manual, confirmação de pagamento via
// billing) e a lógica de cálculo de taxa/comissão é a mesma nos três.
@Injectable()
export class NegotiationCompletionSideEffectsService {
  private readonly logger = new Logger(NegotiationCompletionSideEffectsService.name);

  constructor(
    private readonly notificationsService: NotificationsService,
    private readonly commissionsRepository: CommissionsRepository,
    private readonly usersRepository: UsersRepository,
    private readonly negotiationsRepository: NegotiationsRepository,
    private readonly enqueueBigQueryStatus: EnqueueNegotiationStatusUseCase,
  ) {}

  async handle(negotiation: any, event: CompletionEvent): Promise<void> {
    // Devolve o resultado ao BigQuery. Só enfileira, não escreve lá agora.
    // O .catch é redundante com o try/catch interno do caso de uso — e fica
    // mesmo assim: notificação e comissão não podem depender de um colaborador
    // continuar sendo à prova de exceção. Cobre acordo fechado e negociação
    // concluída; cancelamento e aprovação de desconto não passam por aqui.
    await this.enqueueBigQueryStatus.execute(negotiation.id).catch((error: any) =>
      this.logger.error(
        `Falha ao enfileirar devolução ao BigQuery da negociação ${negotiation.id}: ${error?.message}`,
      ),
    );

    const copy = EVENT_COPY[event];
    this.notificationsService.notifyManagers(
      'SUCCESS',
      copy.title,
      `Negociação com ${negotiation.customer?.name ?? 'cliente'} ${copy.verb}.`,
      ['ADMIN', 'MANAGER'],
      '/negotiations',
    ).catch(() => {});

    const userId = negotiation.createdById;
    if (!userId) return;

    // Payment method vive em FinancialTitle, e uma negociação pode cobrir parcelas
    // de mais de um título (potencialmente com métodos diferentes) — só usa a
    // regra por payment method quando há exatamente 1 valor distinto entre os
    // títulos cobertos; caso ambíguo (0 ou >1), cai no rate padrão em vez de
    // arriscar escolher errado.
    const paymentMethods = await this.negotiationsRepository.findPaymentMethods(negotiation.id);
    const paymentMethod = paymentMethods.length === 1 ? paymentMethods[0] : '';
    const rule = paymentMethod ? await this.commissionsRepository.findRuleByPaymentMethod(paymentMethod) : null;
    // Taxa individual do usuário (User.commissionRate) tem prioridade sobre a
    // regra por payment method — só cai no DEFAULT_COMMISSION_PERCENTAGE se
    // nem o usuário nem a regra tiverem um valor configurado.
    const user = await this.usersRepository.findById(userId);
    const rate = user?.commissionRate != null
      ? Number(user.commissionRate)
      : rule
        ? Number(rule.percentage)
        : DEFAULT_COMMISSION_PERCENTAGE;
    const recovered = Number(negotiation.amountRecovered ?? negotiation.proposedAmount ?? 0);

    this.commissionsRepository.createCommission({
      negotiationId: negotiation.id,
      userId,
      paymentMethod,
      amount: (recovered * rate) / 100,
      rate,
    }).catch((err) => {
      this.logger.error(`Falha ao lançar comissão da negociação ${negotiation.id}: ${err?.message ?? err}`);
    });
  }

  // Best-effort — chamado quando um pagamento CONFIRMED é estornado pelo gateway
  // (ver ChargesRepository.applyStatusFromGatewayTx, status=REFUNDED). Reduz a
  // comissão já lançada proporcionalmente ao amountRecovered revertido, usando a
  // MESMA taxa gravada no lançamento original (não a taxa atual do usuário, que
  // pode ter mudado depois) — sem isso, o vendedor continuava recebendo comissão
  // sobre dinheiro que foi devolvido ao cliente.
  async reverseForRefund(negotiationId: string, updatedAmountRecovered: number): Promise<void> {
    const commission = await this.commissionsRepository.findByNegotiationId(negotiationId);
    if (!commission) return;

    const newAmount = Math.max(0, (updatedAmountRecovered * Number(commission.rate)) / 100);
    await this.commissionsRepository.createCommission({
      negotiationId,
      userId: commission.userId,
      paymentMethod: commission.paymentMethod ?? '',
      amount: newAmount,
      rate: Number(commission.rate),
    }).catch((err) => {
      this.logger.error(`Falha ao reverter comissão da negociação ${negotiationId} por estorno: ${err?.message ?? err}`);
    });
  }
}
