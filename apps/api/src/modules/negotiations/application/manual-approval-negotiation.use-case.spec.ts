import { ManualApprovalNegotiationUseCase } from './manual-approval-negotiation.use-case';
import { NegotiationsRepository } from '../infra/negotiations.repository';
import { NegotiationCompletionSideEffectsService } from './negotiation-completion-side-effects.service';
import { ReceiptsRepository } from '../../receipts/infra/receipts.repository';
import { ResourceNotFoundException, InvalidOperationException } from '../../../shared/exceptions/app.exceptions';

describe('ManualApprovalNegotiationUseCase', () => {
  let negotiationsRepository: Partial<NegotiationsRepository>;
  let completionSideEffects: Partial<NegotiationCompletionSideEffectsService>;
  let receiptsRepository: Partial<ReceiptsRepository>;
  let useCase: ManualApprovalNegotiationUseCase;

  beforeEach(() => {
    negotiationsRepository = {
      findById: jest.fn(),
      registerRecoveryAndComplete: jest.fn(),
    };
    completionSideEffects = { handle: jest.fn().mockResolvedValue(undefined) };
    // Por padrão finge que já existe comprovante VALIDADO — os testes que
    // validam a ausência sobrescrevem para 0.
    receiptsRepository = { countValidatedByNegotiation: jest.fn().mockResolvedValue(1) };
    useCase = new ManualApprovalNegotiationUseCase(
      negotiationsRepository as NegotiationsRepository,
      completionSideEffects as NegotiationCompletionSideEffectsService,
      receiptsRepository as ReceiptsRepository,
    );
  });

  it('lança ResourceNotFoundException quando a negociação não existe', async () => {
    (negotiationsRepository.findById as jest.Mock).mockResolvedValue(null);

    await expect(useCase.execute('neg-1')).rejects.toThrow(ResourceNotFoundException);
  });

  it('lança InvalidOperationException quando a negociação já está COMPLETED', async () => {
    (negotiationsRepository.findById as jest.Mock).mockResolvedValue({ id: 'neg-1', status: 'COMPLETED' });

    await expect(useCase.execute('neg-1')).rejects.toThrow(InvalidOperationException);
    expect(negotiationsRepository.registerRecoveryAndComplete).not.toHaveBeenCalled();
  });

  it('lança InvalidOperationException quando a negociação já está CANCELLED', async () => {
    (negotiationsRepository.findById as jest.Mock).mockResolvedValue({ id: 'neg-1', status: 'CANCELLED' });

    await expect(useCase.execute('neg-1')).rejects.toThrow(InvalidOperationException);
  });

  it('lança InvalidOperationException quando não há comprovante validado anexado', async () => {
    (negotiationsRepository.findById as jest.Mock).mockResolvedValue({
      id: 'neg-1',
      status: 'IN_PROGRESS',
      proposedAmount: 1000,
      remainingBalance: 1000,
    });
    (receiptsRepository.countValidatedByNegotiation as jest.Mock).mockResolvedValue(0);

    await expect(useCase.execute('neg-1')).rejects.toThrow(InvalidOperationException);
    expect(negotiationsRepository.registerRecoveryAndComplete).not.toHaveBeenCalled();
  });

  it('lança InvalidOperationException quando existe comprovante mas ele está REJECTED/PENDING (não VALIDATED)', async () => {
    (negotiationsRepository.findById as jest.Mock).mockResolvedValue({
      id: 'neg-1',
      status: 'IN_PROGRESS',
      proposedAmount: 1000,
      remainingBalance: 1000,
    });
    // countValidatedByNegotiation já filtra por status=VALIDATED no repositório —
    // um comprovante rejeitado ou ainda pendente de revisão resulta em 0 aqui.
    (receiptsRepository.countValidatedByNegotiation as jest.Mock).mockResolvedValue(0);

    await expect(useCase.execute('neg-1')).rejects.toThrow(InvalidOperationException);
    expect(negotiationsRepository.registerRecoveryAndComplete).not.toHaveBeenCalled();
  });

  it('lança InvalidOperationException quando o desconto acima do limite ainda está pendente de aprovação', async () => {
    (negotiationsRepository.findById as jest.Mock).mockResolvedValue({
      id: 'neg-1',
      status: 'IN_PROGRESS',
      proposedAmount: 1000,
      remainingBalance: 1000,
      discountApprovalStatus: 'PENDING',
    });

    await expect(useCase.execute('neg-1')).rejects.toThrow(InvalidOperationException);
    expect(negotiationsRepository.registerRecoveryAndComplete).not.toHaveBeenCalled();
  });

  it('força o restante a zero usando remainingBalance já calculado', async () => {
    (negotiationsRepository.findById as jest.Mock).mockResolvedValue({
      id: 'neg-1',
      status: 'IN_PROGRESS',
      proposedAmount: 1000,
      amountRecovered: 400,
      remainingBalance: 600,
    });
    (negotiationsRepository.registerRecoveryAndComplete as jest.Mock).mockResolvedValue({
      negotiation: { id: 'neg-1', status: 'COMPLETED', amountRecovered: 1000, remainingBalance: 0 },
      justCompleted: true,
    });

    const result = await useCase.execute('neg-1');

    expect(negotiationsRepository.registerRecoveryAndComplete).toHaveBeenCalledWith('neg-1', 600);
    expect(completionSideEffects.handle).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'neg-1', status: 'COMPLETED' }),
      'concluido',
    );
    expect(result.status).toBe('concluido');
  });

  it('calcula o restante a partir de proposedAmount/amountRecovered quando remainingBalance ainda é null', async () => {
    (negotiationsRepository.findById as jest.Mock).mockResolvedValue({
      id: 'neg-1',
      status: 'PENDING',
      proposedAmount: 1000,
      amountRecovered: null,
      remainingBalance: null,
    });
    (negotiationsRepository.registerRecoveryAndComplete as jest.Mock).mockResolvedValue({
      negotiation: { id: 'neg-1', status: 'COMPLETED' },
      justCompleted: true,
    });

    await useCase.execute('neg-1');

    expect(negotiationsRepository.registerRecoveryAndComplete).toHaveBeenCalledWith('neg-1', 1000);
  });

  it('não dispara efeitos colaterais quando por algum motivo não completa (defensivo)', async () => {
    (negotiationsRepository.findById as jest.Mock).mockResolvedValue({
      id: 'neg-1',
      status: 'IN_PROGRESS',
      proposedAmount: 1000,
      amountRecovered: 0,
      remainingBalance: 1000,
    });
    (negotiationsRepository.registerRecoveryAndComplete as jest.Mock).mockResolvedValue({
      negotiation: { id: 'neg-1', status: 'IN_PROGRESS' },
      justCompleted: false,
    });

    await useCase.execute('neg-1');

    expect(completionSideEffects.handle).not.toHaveBeenCalled();
  });

  it('ao concluir, avisa o billing para cancelar as cobranças em aberto (e só ao concluir)', async () => {
    const events = { emitSettledManually: jest.fn().mockResolvedValue(undefined) };
    const comEventos = new ManualApprovalNegotiationUseCase(
      negotiationsRepository as NegotiationsRepository,
      completionSideEffects as NegotiationCompletionSideEffectsService,
      receiptsRepository as ReceiptsRepository,
      events as any,
    );
    (negotiationsRepository.findById as jest.Mock).mockResolvedValue({ id: 'neg-1', status: 'PENDING', proposedAmount: 1000 });
    (negotiationsRepository.registerRecoveryAndComplete as jest.Mock).mockResolvedValue({
      negotiation: { id: 'neg-1', status: 'COMPLETED' },
      justCompleted: true,
    });

    await comEventos.execute('neg-1');
    expect(events.emitSettledManually).toHaveBeenCalledWith('neg-1');

    events.emitSettledManually.mockClear();
    (negotiationsRepository.registerRecoveryAndComplete as jest.Mock).mockResolvedValue({
      negotiation: { id: 'neg-1', status: 'IN_PROGRESS' },
      justCompleted: false,
    });
    await comEventos.execute('neg-1');
    expect(events.emitSettledManually).not.toHaveBeenCalled();
  });
});
