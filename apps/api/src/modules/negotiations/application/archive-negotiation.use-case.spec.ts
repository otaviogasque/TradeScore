import { ArchiveNegotiationUseCase } from './archive-negotiation.use-case';
import { NegotiationsRepository } from '../infra/negotiations.repository';
import { ResourceNotFoundException, InvalidOperationException } from '../../../shared/exceptions/app.exceptions';

const makeNeg = (overrides: Partial<Record<string, any>> = {}) => ({
  id: 'neg-001',
  customerId: 'cst-001',
  createdById: 'usr-001',
  status: 'COMPLETED',
  originalAmount: '5000.00',
  proposedAmount: '3500.00',
  discountAmount: '1500.00',
  discountPercent: '30.00',
  plannedInstallments: 3,
  amountRecovered: '3500.00',
  remainingBalance: '0.00',
  notes: null,
  archivedAt: null,
  createdBy: { id: 'usr-001', name: 'Usuário' },
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

const mockRepo: Partial<NegotiationsRepository> = {
  findById: jest.fn(),
  archive: jest.fn(),
};

describe('ArchiveNegotiationUseCase', () => {
  let useCase: ArchiveNegotiationUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    useCase = new ArchiveNegotiationUseCase(mockRepo as NegotiationsRepository);
  });

  it('lança ResourceNotFoundException quando a negociação não existe', async () => {
    (mockRepo.findById as jest.Mock).mockResolvedValue(null);

    await expect(useCase.execute('ghost')).rejects.toThrow(ResourceNotFoundException);
    expect(mockRepo.archive).not.toHaveBeenCalled();
  });

  it('lança InvalidOperationException quando já está arquivada', async () => {
    (mockRepo.findById as jest.Mock).mockResolvedValue(makeNeg({ archivedAt: new Date() }));

    await expect(useCase.execute('neg-001')).rejects.toThrow(InvalidOperationException);
    expect(mockRepo.archive).not.toHaveBeenCalled();
  });

  it.each(['PENDING', 'IN_PROGRESS', 'AGREED'])(
    'lança InvalidOperationException para status não-terminal (%s)',
    async (status) => {
      (mockRepo.findById as jest.Mock).mockResolvedValue(makeNeg({ status }));

      await expect(useCase.execute('neg-001')).rejects.toThrow(InvalidOperationException);
      expect(mockRepo.archive).not.toHaveBeenCalled();
    },
  );

  it.each(['COMPLETED', 'CANCELLED'])(
    'arquiva com sucesso negociação em status terminal (%s)',
    async (status) => {
      const negotiation = makeNeg({ status });
      (mockRepo.findById as jest.Mock).mockResolvedValue(negotiation);
      (mockRepo.archive as jest.Mock).mockResolvedValue({ ...negotiation, archivedAt: new Date() });

      const result = await useCase.execute('neg-001');

      expect(mockRepo.archive).toHaveBeenCalledWith('neg-001');
      expect(result).toHaveProperty('id', 'neg-001');
      expect(result.archivedAt).not.toBeNull();
    },
  );
});
