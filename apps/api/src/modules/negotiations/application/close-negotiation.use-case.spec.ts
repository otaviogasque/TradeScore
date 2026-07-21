import { CloseNegotiationUseCase } from './close-negotiation.use-case';
import { NegotiationsRepository } from '../infra/negotiations.repository';
import { NotificationsService } from '../../notifications/application/notifications.service';
import { InvalidOperationException, ResourceNotFoundException } from '../../../shared/exceptions/app.exceptions';

describe('CloseNegotiationUseCase', () => {
  let negotiationsRepository: Partial<NegotiationsRepository>;
  let notificationsService: Partial<NotificationsService>;
  let useCase: CloseNegotiationUseCase;

  beforeEach(() => {
    negotiationsRepository = {
      findById: jest.fn(),
      closeAndRevertInstallments: jest.fn(),
    };
    notificationsService = { notifyManagers: jest.fn().mockResolvedValue(undefined) };
    useCase = new CloseNegotiationUseCase(
      negotiationsRepository as NegotiationsRepository,
      notificationsService as NotificationsService,
    );
  });

  it('lança ResourceNotFoundException quando a negociação não existe', async () => {
    (negotiationsRepository.findById as jest.Mock).mockResolvedValue(null);

    await expect(useCase.execute('neg-1')).rejects.toThrow(ResourceNotFoundException);
  });

  it('lança InvalidOperationException quando o status atual não permite encerrar', async () => {
    (negotiationsRepository.findById as jest.Mock).mockResolvedValue({ id: 'neg-1', status: 'COMPLETED' });

    await expect(useCase.execute('neg-1')).rejects.toThrow(InvalidOperationException);
    expect(negotiationsRepository.closeAndRevertInstallments).not.toHaveBeenCalled();
  });

  it('cancela a negociação revertendo as parcelas cobertas (via closeAndRevertInstallments)', async () => {
    (negotiationsRepository.findById as jest.Mock).mockResolvedValue({
      id: 'neg-1',
      status: 'IN_PROGRESS',
      notes: null,
      customer: { name: 'Fulano' },
    });
    (negotiationsRepository.closeAndRevertInstallments as jest.Mock).mockResolvedValue({
      id: 'neg-1',
      status: 'CANCELLED',
    });

    await useCase.execute('neg-1', 'cliente desistiu');

    expect(negotiationsRepository.closeAndRevertInstallments).toHaveBeenCalledWith('neg-1', {
      status: 'CANCELLED',
      notes: 'Encerrada: cliente desistiu',
    });
    expect(notificationsService.notifyManagers).toHaveBeenCalled();
  });
});
