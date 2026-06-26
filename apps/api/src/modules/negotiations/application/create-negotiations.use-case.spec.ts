import { CreateNegotiationsUseCase } from './create-negotiations.use-case';
import { NegotiationsRepository } from '../infra/negotiations.repository';

const mockCreatedNeg = {
  id: 'neg-001',
  debtorId: 'dbt-001',
  createdById: 'usr-001',
  status: 'PENDING',
  originalAmount: '5000.00',
  proposedAmount: '3500.00',
  discountAmount: '1500.00',
  discountPercent: '30.00',
  installments: 3,
  amountRecovered: null,
  remainingBalance: null,
  notes: null,
  createdBy: { id: 'usr-001', name: 'Vendedor' },
  createdAt: new Date(),
  updatedAt: new Date(),
};

const mockRepo: Partial<NegotiationsRepository> = {
  create: jest.fn().mockResolvedValue(mockCreatedNeg),
  findActiveByDebtor: jest.fn().mockResolvedValue(null),
};

describe('CreateNegotiationsUseCase', () => {
  let useCase: CreateNegotiationsUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    useCase = new CreateNegotiationsUseCase(mockRepo as NegotiationsRepository);
  });

  it('cria negociação e retorna resposta mapeada', async () => {
    const dto = {
      debtorId: 'dbt-001',
      originalAmount: 5000,
      proposedAmount: 3500,
      installments: 3,
    };

    const result = await useCase.execute(dto as any, 'usr-001', 'ADMIN');


    expect(mockRepo.create).toHaveBeenCalledWith(expect.objectContaining({
      debtorId: 'dbt-001',
      createdById: 'usr-001',
      originalAmount: 5000,
      proposedAmount: 3500,
      installments: 3,
    }));
    expect(result.status).toBe('pendente');
    expect(result.originalAmount).toBe(5000);
    expect(result.proposedAmount).toBe(3500);
  });

  it('converte status frontend para Prisma ao persistir', async () => {
    const dto = {
      debtorId: 'dbt-001',
      originalAmount: 1000,
      proposedAmount: 900,
      status: 'em_andamento',
    };

    await useCase.execute(dto as any, 'usr-001', 'ADMIN');

    expect(mockRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'IN_PROGRESS' }),
    );
  });

  it('usa installments=1 como padrão quando não informado', async () => {
    const dto = {
      debtorId: 'dbt-001',
      originalAmount: 1000,
      proposedAmount: 800,
    };

    await useCase.execute(dto as any, 'usr-001', 'ADMIN');

    expect(mockRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({ installments: 1 }),
    );
  });

  it('inclui campos opcionais quando fornecidos', async () => {
    const dto = {
      debtorId: 'dbt-001',
      originalAmount: 1000,
      proposedAmount: 700,
      discountAmount: 300,
      discountPercent: 30,
      notes: 'Condições especiais acordadas',
    };

    await useCase.execute(dto as any, 'usr-001', 'ADMIN');

    const call = (mockRepo.create as jest.Mock).mock.calls[0][0];
    expect(call.discountAmount).toBe(300);
    expect(call.discountPercent).toBe(30);
    expect(call.notes).toBe('Condições especiais acordadas');
  });
});
