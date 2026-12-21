import { Injectable, Logger, Optional } from '@nestjs/common';
import { TtlCacheService } from '../../../shared/cache/ttl-cache.service';
import { SharedCacheService } from '../../../shared/cache/shared-cache.service';
import { NotificationsService } from '../../notifications/application/notifications.service';
import { CommissionsRepository } from '../../commissions/infra/commissions.repository';
import { snapshotFor, splitCommission } from '../../commissions/domain/commission-policy';
import { NegotiationsRepository } from '../infra/negotiations.repository';
import { EnqueueNegotiationStatusUseCase } from '../../bigquery-writeback/application/enqueue-negotiation-status.use-case';
import { PipedriveRenegotiationService } from '../../../infra/pipedrive/pipedrive-renegotiation.service';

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
    private readonly negotiationsRepository: NegotiationsRepository,
    private readonly enqueueBigQueryStatus: EnqueueNegotiationStatusUseCase,
    // Opcionais só para os specs que constroem o serviço na mão.
    @Optional() private readonly listCache?: TtlCacheService,
    @Optional() private readonly sharedCache?: SharedCacheService,
    @Optional() private readonly pipedrive?: PipedriveRenegotiationService,
  ) {}

  async handle(negotiation: any, event: CompletionEvent): Promise<void> {
    // A negociação concluída muda o status derivado do aluno (as parcelas
    // cobertas viram PAID e o título sai de IN_NEGOTIATION). Sem limpar o cache
    // da lista, a Gestão de Inadimplentes seguia mostrando "Em Negociação" até o
    // cache vencer — a mesma limpeza que criar/editar/excluir aluno já fazem.
    this.listCache?.invalidate('customers-all');
    this.listCache?.invalidate('customers-lite');
    void this.sharedCache?.invalidate('dashboard-stats');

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

    // Primeiro pagamento: nota no deal do aluno e deal para "Suporte Ok". Na
    // conclusão de um parcelado a nota do acordo já existe e nada se repete.
    const pipedrive = this.pipedrive?.onFirstPayment(negotiation.id);

    const copy = EVENT_COPY[event];
    const aviso = this.notificationsService.notifyManagers(
      'SUCCESS',
      copy.title,
      `Negociação com ${negotiation.customer?.name ?? 'cliente'} ${copy.verb}.`,
      ['ADMIN', 'MANAGER'],
      '/negotiations',
    ).catch(() => {});

    // Pipedrive e aviso correm junto com a comissão, mas handle só termina com
    // tudo pronto: quem chama roda handle via runInBackground (waitUntil), e o
    // que ficasse solto aqui a Vercel cortaria ao congelar a função.
    try {
      await this.launchCommission(negotiation);
    } finally {
      await Promise.all([pipedrive, aviso]);
    }
  }

  private async launchCommission(negotiation: any): Promise<void> {
    const userId = negotiation.createdById;
    if (!userId) return;

    // Regra por tempo de atraso + split da dupla (ver commission-policy.ts). A
    // fotografia (taxa, atraso, dupla) é gravada aqui, no acordo; o valor em si
    // a tela de Comissões recalcula sobre o recebido até o momento.
    //
    // paymentMethod: só registro — vive em FinancialTitle e uma negociação pode
    // cobrir títulos com formas diferentes; vazio quando não há uma só.
    const paymentMethods = await this.negotiationsRepository.findPaymentMethods(negotiation.id);
    const paymentMethod = paymentMethods.length === 1 ? paymentMethods[0] : '';
    // Acordo e conclusão passam os dois por aqui: a fotografia é a do PRIMEIRO
    // lançamento, para uma mudança na configuração entre um e outro não mexer
    // num acordo já fechado.
    const existente = await this.commissionsRepository.findByNegotiationId(negotiation.id);
    const snapshot = existente && existente.negotiatorShare != null
      ? {
          rate: Number(existente.rate),
          daysOverdue: existente.daysOverdue ?? 0,
          partnerId: existente.partnerId,
          negotiatorShare: Number(existente.negotiatorShare),
        }
      : snapshotFor(
          { createdAt: negotiation.createdAt ? new Date(negotiation.createdAt) : new Date(), createdById: userId },
          await this.commissionsRepository.findCoveredDueDates(negotiation.id),
          await this.commissionsRepository.getConfig(),
        );
    const recovered = Number(negotiation.amountRecovered ?? 0);

    await this.commissionsRepository.createCommission({
      negotiationId: negotiation.id,
      userId,
      paymentMethod,
      amount: splitCommission(recovered, snapshot).total,
      ...snapshot,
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

    const newAmount = Math.max(0, Math.round(updatedAmountRecovered * Number(commission.rate)) / 100);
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
