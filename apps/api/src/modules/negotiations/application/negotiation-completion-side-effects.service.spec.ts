import { Logger } from '@nestjs/common';
import { NegotiationCompletionSideEffectsService } from './negotiation-completion-side-effects.service';
import { NotificationsService } from '../../notifications/application/notifications.service';
import { CommissionsRepository } from '../../commissions/infra/commissions.repository';
import { DEFAULT_COMMISSION_PERCENTAGE } from '../../commissions/domain/commission.entity';
import { UsersRepository } from '../../users/infra/users.repository';
import { NegotiationsRepository } from '../infra/negotiations.repository';
import { EnqueueNegotiationStatusUseCase } from '../../bigquery-writeback/application/enqueue-negotiation-status.use-case';

describe('NegotiationCompletionSideEffectsService', () => {
  let notificationsService: Partial<NotificationsService>;
  let commissionsRepository: Partial<CommissionsRepository>;
  let usersRepository: Partial<UsersRepository>;
  let negotiationsRepository: Partial<NegotiationsRepository>;
  let enqueueBigQueryStatus: Partial<EnqueueNegotiationStatusUseCase>;
  let service: NegotiationCompletionSideEffectsService;

  beforeEach(() => {
    notificationsService = { notifyManagers: jest.fn().mockResolvedValue(undefined) };
    commissionsRepository = {
      findRuleByPaymentMethod: jest.fn().mockResolvedValue(null),
      createCommission: jest.fn().mockResolvedValue(undefined),
      findByNegotiationId: jest.fn(),
    };
    usersRepository = {
      findById: jest.fn().mockResolvedValue({ id: 'usr-1', commissionRate: null }),
    };
    negotiationsRepository = {
      findPaymentMethods: jest.fn().mockResolvedValue([]),
    };
    enqueueBigQueryStatus = { execute: jest.fn().mockResolvedValue(undefined) };
    service = new NegotiationCompletionSideEffectsService(
      notificationsService as NotificationsService,
      commissionsRepository as CommissionsRepository,
      usersRepository as UsersRepository,
      negotiationsRepository as NegotiationsRepository,
      enqueueBigQueryStatus as EnqueueNegotiationStatusUseCase,
    );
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

  it('cria comissão com base em amountRecovered e o percentual padrão', async () => {
    await service.handle(
      { id: 'neg-1', createdById: 'usr-1', amountRecovered: 800, proposedAmount: 1000 },
      'concluido',
    );

    expect(commissionsRepository.createCommission).toHaveBeenCalledWith({
      negotiationId: 'neg-1',
      userId: 'usr-1',
      paymentMethod: '',
      amount: (800 * DEFAULT_COMMISSION_PERCENTAGE) / 100,
      rate: DEFAULT_COMMISSION_PERCENTAGE,
    });
  });

  it('usa proposedAmount como base quando amountRecovered ainda não foi setado', async () => {
    await service.handle({ id: 'neg-1', createdById: 'usr-1', amountRecovered: null, proposedAmount: 1000 }, 'concluido');

    expect(commissionsRepository.createCommission).toHaveBeenCalledWith(
      expect.objectContaining({ amount: (1000 * DEFAULT_COMMISSION_PERCENTAGE) / 100 }),
    );
  });

  it('usa a taxa individual do usuário (User.commissionRate) em vez do percentual padrão', async () => {
    (usersRepository.findById as jest.Mock).mockResolvedValue({ id: 'usr-1', commissionRate: 12 });

    await service.handle(
      { id: 'neg-1', createdById: 'usr-1', amountRecovered: 800, proposedAmount: 1000 },
      'concluido',
    );

    expect(commissionsRepository.createCommission).toHaveBeenCalledWith({
      negotiationId: 'neg-1',
      userId: 'usr-1',
      paymentMethod: '',
      amount: (800 * 12) / 100,
      rate: 12,
    });
  });

  it('usa a regra por payment method quando há exatamente 1 método distinto entre os títulos cobertos', async () => {
    (negotiationsRepository.findPaymentMethods as jest.Mock).mockResolvedValue(['PIX']);
    (commissionsRepository.findRuleByPaymentMethod as jest.Mock).mockResolvedValue({ percentage: 8 });

    await service.handle(
      { id: 'neg-1', createdById: 'usr-1', amountRecovered: 800, proposedAmount: 1000 },
      'concluido',
    );

    expect(commissionsRepository.findRuleByPaymentMethod).toHaveBeenCalledWith('PIX');
    expect(commissionsRepository.createCommission).toHaveBeenCalledWith({
      negotiationId: 'neg-1',
      userId: 'usr-1',
      paymentMethod: 'PIX',
      amount: (800 * 8) / 100,
      rate: 8,
    });
  });

  it('não usa regra por payment method quando os títulos cobertos têm métodos diferentes (ambíguo)', async () => {
    (negotiationsRepository.findPaymentMethods as jest.Mock).mockResolvedValue(['PIX', 'BOLETO']);

    await service.handle(
      { id: 'neg-1', createdById: 'usr-1', amountRecovered: 800, proposedAmount: 1000 },
      'concluido',
    );

    expect(commissionsRepository.findRuleByPaymentMethod).not.toHaveBeenCalled();
    expect(commissionsRepository.createCommission).toHaveBeenCalledWith(
      expect.objectContaining({ paymentMethod: '', rate: DEFAULT_COMMISSION_PERCENTAGE }),
    );
  });

  it('cai no percentual padrão quando o usuário não tem taxa individual configurada', async () => {
    (usersRepository.findById as jest.Mock).mockResolvedValue({ id: 'usr-1', commissionRate: null });

    await service.handle(
      { id: 'neg-1', createdById: 'usr-1', amountRecovered: 800, proposedAmount: 1000 },
      'concluido',
    );

    expect(commissionsRepository.createCommission).toHaveBeenCalledWith(
      expect.objectContaining({ rate: DEFAULT_COMMISSION_PERCENTAGE }),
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
