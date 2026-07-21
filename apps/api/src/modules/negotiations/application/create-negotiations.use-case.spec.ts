import { NotFoundException, ConflictException } from '@nestjs/common';
import { CreateNegotiationsUseCase } from './create-negotiations.use-case';
import { NegotiationsRepository } from '../infra/negotiations.repository';
import { CustomersRepository } from '../../customers/infra/customers.repository';
import { FinancialTitlesRepository } from '../../financial-titles/infra/financial-titles.repository';

const mockCustomer = { id: 'cst-001', name: 'João Silva' };

const mockCreatedNeg = {
  id: 'neg-001',
  customerId: 'cst-001',
  createdById: 'usr-001',
  status: 'PENDING',
  originalAmount: '1500.00',
  proposedAmount: '1200.00',
  discountAmount: null,
  discountPercent: null,
  plannedInstallments: 1,
  amountRecovered: null,
  remainingBalance: null,
  notes: null,
  createdBy: { id: 'usr-001', name: 'Vendedor' },
  createdAt: new Date(),
  updatedAt: new Date(),
};

const mockInstallments = [
  { id: 'inst-1', amount: 1000, status: 'PENDING', financialTitleId: 'title-1', financialTitle: { customerId: 'cst-001' } },
  { id: 'inst-2', amount: 500, status: 'OVERDUE', financialTitleId: 'title-1', financialTitle: { customerId: 'cst-001' } },
];

const mockRepo: Partial<NegotiationsRepository> = {
  createWithInstallments: jest.fn().mockResolvedValue(mockCreatedNeg),
  findActiveByCustomer: jest.fn().mockResolvedValue(null),
  findActiveNegotiationInstallmentIds: jest.fn().mockResolvedValue([]),
};

const mockCustomersRepo: Partial<CustomersRepository> = {
  findById: jest.fn().mockResolvedValue(mockCustomer),
};

const mockFinancialTitlesRepo: Partial<FinancialTitlesRepository> = {
  findInstallmentsByIds: jest.fn().mockResolvedValue(mockInstallments),
};

describe('CreateNegotiationsUseCase', () => {
  let useCase: CreateNegotiationsUseCase;

  const baseDto = {
    customerId: 'cst-001',
    installmentIds: ['inst-1', 'inst-2'],
    proposedAmount: 1200,
  };

  beforeEach(() => {
    jest.clearAllMocks();
    (mockCustomersRepo.findById as jest.Mock).mockResolvedValue(mockCustomer);
    (mockFinancialTitlesRepo.findInstallmentsByIds as jest.Mock).mockResolvedValue(mockInstallments);
    (mockRepo.findActiveNegotiationInstallmentIds as jest.Mock).mockResolvedValue([]);
    (mockRepo.findActiveByCustomer as jest.Mock).mockResolvedValue(null);
    useCase = new CreateNegotiationsUseCase(
      mockRepo as NegotiationsRepository,
      mockCustomersRepo as CustomersRepository,
      mockFinancialTitlesRepo as FinancialTitlesRepository,
    );
  });

  it('cria negociação vinculando as parcelas selecionadas e retorna resposta mapeada', async () => {
    const result = await useCase.execute(baseDto as any, 'usr-001', 'ADMIN');

    expect(mockRepo.createWithInstallments).toHaveBeenCalledWith(
      expect.objectContaining({ customerId: 'cst-001', createdById: 'usr-001', proposedAmount: 1200 }),
      [
        { id: 'inst-1', amount: 1000, financialTitleId: 'title-1' },
        { id: 'inst-2', amount: 500, financialTitleId: 'title-1' },
      ],
    );
    expect(result.status).toBe('pendente');
    expect(result.proposedAmount).toBe(1200);
  });

  it('converte status frontend para Prisma ao persistir', async () => {
    await useCase.execute({ ...baseDto, status: 'em_andamento' } as any, 'usr-001', 'ADMIN');

    expect(mockRepo.createWithInstallments).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'IN_PROGRESS' }),
      expect.anything(),
    );
  });

  it('usa plannedInstallments=1 como padrão quando não informado', async () => {
    await useCase.execute(baseDto as any, 'usr-001', 'ADMIN');

    expect(mockRepo.createWithInstallments).toHaveBeenCalledWith(
      expect.objectContaining({ plannedInstallments: 1 }),
      expect.anything(),
    );
  });

  it('lança NotFoundException quando customerId não existe', async () => {
    (mockCustomersRepo.findById as jest.Mock).mockResolvedValue(null);

    await expect(useCase.execute(baseDto as any, 'usr-001', 'ADMIN')).rejects.toThrow(NotFoundException);
    expect(mockRepo.createWithInstallments).not.toHaveBeenCalled();
  });

  it('lança ConflictException quando operador tenta negociar débito já em andamento com outro', async () => {
    (mockRepo.findActiveByCustomer as jest.Mock).mockResolvedValue({
      createdById: 'outro-usr',
      createdBy: { name: 'Maria' },
    });

    await expect(useCase.execute(baseDto as any, 'usr-001', 'OPERATOR')).rejects.toThrow(ConflictException);
    expect(mockRepo.createWithInstallments).not.toHaveBeenCalled();
  });

  it('lança ConflictException quando alguma parcela informada não existe', async () => {
    (mockFinancialTitlesRepo.findInstallmentsByIds as jest.Mock).mockResolvedValue([mockInstallments[0]]);

    await expect(useCase.execute(baseDto as any, 'usr-001', 'ADMIN')).rejects.toThrow(ConflictException);
    expect(mockRepo.createWithInstallments).not.toHaveBeenCalled();
  });

  it('lança ConflictException quando alguma parcela pertence a outro cliente', async () => {
    (mockFinancialTitlesRepo.findInstallmentsByIds as jest.Mock).mockResolvedValue([
      mockInstallments[0],
      { ...mockInstallments[1], financialTitle: { customerId: 'outro-cliente' } },
    ]);

    await expect(useCase.execute(baseDto as any, 'usr-001', 'ADMIN')).rejects.toThrow(ConflictException);
    expect(mockRepo.createWithInstallments).not.toHaveBeenCalled();
  });

  it('lança ConflictException quando alguma parcela não está PENDING/OVERDUE', async () => {
    (mockFinancialTitlesRepo.findInstallmentsByIds as jest.Mock).mockResolvedValue([
      mockInstallments[0],
      { ...mockInstallments[1], status: 'PAID' },
    ]);

    await expect(useCase.execute(baseDto as any, 'usr-001', 'ADMIN')).rejects.toThrow(ConflictException);
    expect(mockRepo.createWithInstallments).not.toHaveBeenCalled();
  });

  it('lança ConflictException quando alguma parcela já está coberta por outra negociação ativa', async () => {
    (mockRepo.findActiveNegotiationInstallmentIds as jest.Mock).mockResolvedValue(['inst-2']);

    await expect(useCase.execute(baseDto as any, 'usr-001', 'ADMIN')).rejects.toThrow(ConflictException);
    expect(mockRepo.createWithInstallments).not.toHaveBeenCalled();
  });
});
