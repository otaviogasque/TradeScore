import { Injectable } from '@nestjs/common';
import { NotificationsService } from '../../notifications/application/notifications.service';
import { CommissionsRepository } from '../../commissions/infra/commissions.repository';
import { DEFAULT_COMMISSION_PERCENTAGE } from '../../commissions/domain/commission.entity';
import { UsersRepository } from '../../users/infra/users.repository';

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
  constructor(
    private readonly notificationsService: NotificationsService,
    private readonly commissionsRepository: CommissionsRepository,
    private readonly usersRepository: UsersRepository,
  ) {}

  async handle(negotiation: any, event: CompletionEvent): Promise<void> {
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
    // de mais de um título (potencialmente com métodos diferentes) — sem uma regra
    // clara de qual prevalece, cai no rate padrão em vez de arriscar escolher errado.
    const paymentMethod = '';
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
    }).catch(() => {});
  }
}
