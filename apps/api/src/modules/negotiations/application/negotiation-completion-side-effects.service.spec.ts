import { Logger } from '@nestjs/common';
import { NegotiationCompletionSideEffectsService } from './negotiation-completion-side-effects.service';
import { NotificationsService } from '../../notifications/application/notifications.service';
import { CommissionsRepository } from '../../commissions/infra/commissions.repository';
import { DEFAULT_COMMISSION_CONFIG } from '../../commissions/domain/commission-policy';
import { NegotiationsRepository } from '../infra/negotiations.repository';
import { EnqueueNegotiationStatusUseCase } from '../../bigquery-writeback/application/enqueue-negotiation-status.use-case';

describe('NegotiationCompletionSideEffectsService', () => {
  let notificationsService: Partial<NotificationsService>;
  let commissionsRepository: Partial<CommissionsRepository>;
  let negotiationsRepository: Partial<NegotiationsRepository>;
  let enqueueBigQueryStatus: Partial<EnqueueNegotiationStatusUseCase>;
  let service: NegotiationCompletionSideEffectsService;

  beforeEach(() => {
    notificationsService = { notifyManagers: jest.fn().mockResolvedValue(undefined) };
    commissionsRepository = {
      createCommission: jest.fn().mockResolvedValue(undefined),
      findByNegotiationId: jest.fn().mockResolvedValue(null),
      // Parcela mais antiga vencida em 01/07 e acordo em 15/08: 45 dias -> faixa de 11%.
      findCoveredDueDates: jest.fn().mockResolvedValue([new Date('2026-08-01'), new Date('2026-07-01')]),
      getConfig: jest.fn().mockResolvedValue({ ...DEFAULT_COMMISSION_CONFIG, partnerUserId: 'simone' }),
    };
    negotiationsRepository = {
      findPaymentMethods: jest.fn().mockResolvedValue([]),
    };
    enqueueBigQueryStatus = { execute: jest.fn().mockResolvedValue(undefined) };
    service = new NegotiationCompletionSideEffectsService(
      notificationsService as NotificationsService,
      commissionsRepository as CommissionsRepository,
      negotiationsRepository as NegotiationsRepository,
      enqueueBigQueryStatus as EnqueueNegotiationStatusUseCase,
    );
  });

  it('limpa o cache da lista de alunos e do dashboard ao concluir', async () => {
    const listCache = { invalidate: jest.fn() };
    const sharedCache = { invalidate: jest.fn().mockResolvedValue(undefined) };
    const comCache = new NegotiationCompletionSideEffectsService(
      notificationsService as NotificationsService,
      commissionsRepository as CommissionsRepository,
      negotiationsRepository as NegotiationsRepository,
      enqueueBigQueryStatus as EnqueueNegotiationStatusUseCase,
      listCache as any,
      sharedCache as any,
    );

    await comCache.handle({ id: 'neg-1', createdById: 'usr-1', proposedAmount: 1000, customer: { name: 'Fulano' } }, 'concluido');

    expect(listCache.invalidate).toHaveBeenCalledWith('customers-all');
    expect(listCache.invalidate).toHaveBeenCalledWith('customers-lite');
    expect(sharedCache.invalidate).toHaveBeenCalledWith('dashboard-stats');
  });

  it('avisa o Pipedrive com o id da negociação', async () => {
    const pipedrive = { onFirstPayment: jest.fn().mockResolvedValue(undefined) };
    const comPipedrive = new NegotiationCompletionSideEffectsService(
      notificationsService as NotificationsService,
      commissionsRepository as CommissionsRepository,
      negotiationsRepository as NegotiationsRepository,
      enqueueBigQueryStatus as EnqueueNegotiationStatusUseCase,
      undefined,
      undefined,
      pipedrive as any,
    );

    await comPipedrive.handle({ id: 'neg-1', createdById: 'usr-1', proposedAmount: 1000, customer: { name: 'Fulano' } }, 'acordado');

    expect(pipedrive.onFirstPayment).toHaveBeenCalledWith('neg-1');
  });

  it('só termina depois do Pipedrive (quem chama roda handle via waitUntil)', async () => {
    let liberar!: () => void;
    const pipedrive = { onFirstPayment: jest.fn(() => new Promise<void>((r) => (liberar = r))) };
    const comPipedrive = new NegotiationCompletionSideEffectsService(
      notificationsService as NotificationsService,
      commissionsRepository as CommissionsRepository,
      negotiationsRepository as NegotiationsRepository,
      enqueueBigQueryStatus as EnqueueNegotiationStatusUseCase,
      undefined,
      undefined,
      pipedrive as any,
    );

    let terminou = false;
    const p = comPipedrive
      .handle({ id: 'neg-1', createdById: 'usr-1', proposedAmount: 1000, customer: { name: 'Fulano' } }, 'acordado')
      .then(() => (terminou = true));
    await new Promise((r) => setTimeout(r, 20));
    expect(commissionsRepository.createCommission).toHaveBeenCalled();
    expect(terminou).toBe(false);
    liberar();
    await p;
    expect(terminou).toBe(true);
  });

  it('enfileira a devolução do status para o BigQuery', async () => {
    await service.handle({ id: 'neg-1', createdById: 'usr-1', proposedAmount: 1000, customer: { name: 'Fulano' } }, 'acordado');

    expect(enqueueBigQueryStatus.execute).toHaveBeenCalledWith('neg-1');
  });

  it('conclui os demais efeitos mesmo se o enfileiramento para o BigQuery falhar', async () => {
    // O enqueue é best-effort: uma falha na devolução não pode impedir a
    // notificação nem o lançamento da comissão.
    (enqueueBigQueryStatus.execute as jest.Mock).mockRejectedValue(new Error('BigQuery fora'));

    await expect(
      service.handle({ id: 'neg-1', createdById: 'usr-1', proposedAmount: 1000, customer: { name: 'Fulano' } }, 'acordado'),
    ).resolves.toBeUndefined();

    expect(commissionsRepository.createCommission).toHaveBeenCalled();
  });

  it('notifica gestores com o texto de acordo fechado quando event=acordado', async () => {
    await service.handle({ id: 'neg-1', createdById: 'usr-1', proposedAmount: 1000, customer: { name: 'Fulano' } }, 'acordado');

    expect(notificationsService.notifyManagers).toHaveBeenCalledWith(
      'SUCCESS',
      'Acordo fechado',
      expect.stringContaining('Fulano'),
      ['ADMIN', 'MANAGER'],
      '/negotiations',
    );
  });

  it('notifica gestores com o texto de conclusão quando event=concluido', async () => {
    await service.handle({ id: 'neg-1', createdById: 'usr-1', proposedAmount: 1000, customer: { name: 'Fulano' } }, 'concluido');

    expect(notificationsService.notifyManagers).toHaveBeenCalledWith(
      'SUCCESS',
      'Negociação concluída',
      expect.stringContaining('Fulano'),
      ['ADMIN', 'MANAGER'],
      '/negotiations',
    );
  });

  it('lança comissão usando amountRecovered e o rate padrão quando não há createdById definido não cria comissão', async () => {
    await service.handle({ id: 'neg-1', createdById: null, proposedAmount: 1000 }, 'concluido');

    expect(commissionsRepository.createCommission).not.toHaveBeenCalled();
  });

  const acordo = { id: 'neg-1', createdById: 'usr-1', createdAt: new Date('2026-08-15T14:00:00Z'), amountRecovered: 800, proposedAmount: 1000 };

  it('grava a faixa pelo atraso da parcela mais antiga até o acordo e o split da dupla', async () => {
    await service.handle(acordo, 'acordado');

    expect(commissionsRepository.createCommission).toHaveBeenCalledWith({
      negotiationId: 'neg-1',
      userId: 'usr-1',
      paymentMethod: '',
      amount: 88,
      rate: 11,
      daysOverdue: 45,
      partnerId: 'simone',
      negotiatorShare: 18.18,
    });
  });

  it('comissão é sobre o RECEBIDO: acordo sem pagamento ainda grava valor zero', async () => {
    await service.handle({ ...acordo, amountRecovered: null }, 'acordado');

    expect(commissionsRepository.createCommission).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 0, rate: 11 }),
    );
  });

  it('negociação da própria parceira fica sem split (100% dela)', async () => {
    await service.handle({ ...acordo, createdById: 'simone' }, 'acordado');

    expect(commissionsRepository.createCommission).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'simone', partnerId: null, negotiatorShare: 100 }),
    );
  });

  it('na conclusão mantém a fotografia do acordo, mesmo se a configuração mudou', async () => {
    (commissionsRepository.findByNegotiationId as jest.Mock).mockResolvedValue({
      rate: 2, daysOverdue: 20, partnerId: 'simone', negotiatorShare: 18.18,
    });

    await service.handle({ ...acordo, amountRecovered: 1000 }, 'concluido');

    expect(commissionsRepository.getConfig).not.toHaveBeenCalled();
    expect(commissionsRepository.createCommission).toHaveBeenCalledWith(
      expect.objectContaining({ rate: 2, daysOverdue: 20, amount: 20 }),
    );
  });

  it('guarda a forma de pagamento quando os títulos cobertos têm uma só', async () => {
    (negotiationsRepository.findPaymentMethods as jest.Mock).mockResolvedValue(['PIX']);

    await service.handle(acordo, 'concluido');

    expect(commissionsRepository.createCommission).toHaveBeenCalledWith(
      expect.objectContaining({ paymentMethod: 'PIX' }),
    );
  });

  it('loga o erro (sem lançar) quando a criação da comissão falha', async () => {
    const loggerSpy = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    (commissionsRepository.createCommission as jest.Mock).mockRejectedValue(new Error('db down'));

    await service.handle(
      { id: 'neg-1', createdById: 'usr-1', amountRecovered: 800, proposedAmount: 1000 },
      'concluido',
    );
    await new Promise((resolve) => setImmediate(resolve));

    expect(loggerSpy).toHaveBeenCalledWith(expect.stringContaining('neg-1'));
    loggerSpy.mockRestore();
  });

  describe('reverseForRefund', () => {
    it('recalcula a comissão com a MESMA taxa gravada no lançamento original, usando o novo amountRecovered', async () => {
      (commissionsRepository.findByNegotiationId as jest.Mock).mockResolvedValue({
        id: 'comm-1', negotiationId: 'neg-1', userId: 'usr-1', paymentMethod: '', rate: 12,
      });

      await service.reverseForRefund('neg-1', 400);

      expect(commissionsRepository.createCommission).toHaveBeenCalledWith({
        negotiationId: 'neg-1',
        userId: 'usr-1',
        paymentMethod: '',
        amount: (400 * 12) / 100,
        rate: 12,
      });
    });

    it('não faz nada quando a negociação não tem comissão lançada', async () => {
      (commissionsRepository.findByNegotiationId as jest.Mock).mockResolvedValue(null);

      await service.reverseForRefund('neg-1', 400);

      expect(commissionsRepository.createCommission).not.toHaveBeenCalled();
    });

    it('nunca deixa o valor da comissão negativo (estorno maior que o lançado)', async () => {
      (commissionsRepository.findByNegotiationId as jest.Mock).mockResolvedValue({
        id: 'comm-1', negotiationId: 'neg-1', userId: 'usr-1', paymentMethod: '', rate: 10,
      });

      await service.reverseForRefund('neg-1', 0);

      expect(commissionsRepository.createCommission).toHaveBeenCalledWith(
        expect.objectContaining({ amount: 0 }),
      );
    });
  });
});
