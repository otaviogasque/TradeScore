import { NegotiationCompletionSideEffectsService } from './negotiation-completion-side-effects.service';
import { NotificationsService } from '../../notifications/application/notifications.service';
import { CommissionsRepository } from '../../commissions/infra/commissions.repository';
import { DEFAULT_COMMISSION_PERCENTAGE } from '../../commissions/domain/commission.entity';

describe('NegotiationCompletionSideEffectsService', () => {
  let notificationsService: Partial<NotificationsService>;
  let commissionsRepository: Partial<CommissionsRepository>;
  let service: NegotiationCompletionSideEffectsService;

  beforeEach(() => {
    notificationsService = { notifyManagers: jest.fn().mockResolvedValue(undefined) };
    commissionsRepository = {
      findRuleByPaymentMethod: jest.fn().mockResolvedValue(null),
      createCommission: jest.fn().mockResolvedValue(undefined),
    };
    service = new NegotiationCompletionSideEffectsService(
      notificationsService as NotificationsService,
      commissionsRepository as CommissionsRepository,
    );
  });

  it('notifica gestores com o texto de acordo fechado quando event=acordado', async () => {
    await service.handle({ id: 'neg-1', createdById: 'usr-1', proposedAmount: 1000, customer: { name: 'Fulano' } }, 'acordado');

    expect(notificationsService.notifyManagers).toHaveBeenCalledWith(
      'SUCCESS',
      'Acordo fechado',
      expect.stringContaining('Fulano'),
    );
  });

  it('notifica gestores com o texto de conclusão quando event=concluido', async () => {
    await service.handle({ id: 'neg-1', createdById: 'usr-1', proposedAmount: 1000, customer: { name: 'Fulano' } }, 'concluido');

    expect(notificationsService.notifyManagers).toHaveBeenCalledWith(
      'SUCCESS',
      'Negociação concluída',
      expect.stringContaining('Fulano'),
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
});
