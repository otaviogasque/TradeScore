import { ListNegotiationsUseCase } from './list-negotiations.use-case';
import { NegotiationsRepository } from '../infra/negotiations.repository';

const makeNeg = (id: string, createdById: string, debtorId = 'dbt-001') => ({
  id,
  debtorId,
  createdById,
  status: 'PENDING',
  originalAmount: '5000.00',
  proposedAmount: '3500.00',
  discountAmount: '1500.00',
  discountPercent: '30.00',
  installments: 3,
  amountRecovered: null,
  remainingBalance: null,
  notes: null,
  createdBy: { id: createdById, name: 'Usuário' },
  createdAt: new Date(),
  updatedAt: new Date(),
});

const OPERATOR_A = 'usr-operator-a';
const OPERATOR_B = 'usr-operator-b';

const allNegotiations = [
  makeNeg('neg-001', OPERATOR_A),
  makeNeg('neg-002', OPERATOR_B),
  makeNeg('neg-003', OPERATOR_A, 'dbt-002'),
];

const mockRepo: Partial<NegotiationsRepository> = {
  findAll: jest.fn(),
  findActiveByDebtor: jest.fn(),
};

describe('ListNegotiationsUseCase', () => {
  let useCase: ListNegotiationsUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    useCase = new ListNegotiationsUseCase(mockRepo as NegotiationsRepository);
  });

  // ─── Escopo por createdById (OPERATOR) ──────────────────────────────────────

  it('passa createdById ao repositório quando fornecido', async () => {
    (mockRepo.findAll as jest.Mock).mockResolvedValue([makeNeg('neg-001', OPERATOR_A)]);

    await useCase.execute(undefined, undefined, OPERATOR_A);

    expect(mockRepo.findAll).toHaveBeenCalledWith(undefined, undefined, OPERATOR_A);
  });

  it('não filtra por createdById quando undefined (MANAGER/ADMIN)', async () => {
    (mockRepo.findAll as jest.Mock).mockResolvedValue(allNegotiations);

    await useCase.execute(undefined, undefined, undefined);

    expect(mockRepo.findAll).toHaveBeenCalledWith(undefined, undefined, undefined);
  });

  it('combina filtro debtorId + createdById — OPERATOR vê apenas as próprias dentro do devedor', async () => {
    const ownNeg = makeNeg('neg-001', OPERATOR_A);
    (mockRepo.findAll as jest.Mock).mockResolvedValue([ownNeg]);

    await useCase.execute('dbt-001', undefined, OPERATOR_A);

    expect(mockRepo.findAll).toHaveBeenCalledWith('dbt-001', undefined, OPERATOR_A);
  });

  it('retorna lista mapeada pelo domain mapper', async () => {
    (mockRepo.findAll as jest.Mock).mockResolvedValue([makeNeg('neg-001', OPERATOR_A)]);

    const result = await useCase.execute(undefined, undefined, OPERATOR_A);

    expect(Array.isArray(result)).toBe(true);
    expect(result[0]).toHaveProperty('id', 'neg-001');
  });

  // ─── getActiveLock ───────────────────────────────────────────────────────────

  describe('getActiveLock', () => {
    it('retorna lockedById null quando não há negociação ativa', async () => {
      (mockRepo.findActiveByDebtor as jest.Mock).mockResolvedValue(null);

      const result = await useCase.getActiveLock('dbt-001');

      expect(result).toEqual({ lockedById: null, lockedByName: null });
    });

    it('retorna lockedById e lockedByName quando existe negociação ativa', async () => {
      (mockRepo.findActiveByDebtor as jest.Mock).mockResolvedValue({
        createdById: OPERATOR_A,
        createdBy: { name: 'Operador A' },
      });

      const result = await useCase.getActiveLock('dbt-001');

      expect(result).toEqual({ lockedById: OPERATOR_A, lockedByName: 'Operador A' });
    });

    it('retorna lockedById null quando debtorId não é fornecido', async () => {
      const result = await useCase.getActiveLock('');

      expect(result).toEqual({ lockedById: null, lockedByName: null });
      expect(mockRepo.findActiveByDebtor).not.toHaveBeenCalled();
    });
  });
});
