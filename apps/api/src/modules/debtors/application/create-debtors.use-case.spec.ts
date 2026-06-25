import { CreateDebtorsUseCase } from './create-debtors.use-case';
import { DebtorsRepository } from '../infra/debtors.repository';
import { NotificationsService } from '../../notifications/application/notifications.service';

const mockCreatedDebtor = {
  id: 'dbt-001',
  name: 'Maria Souza',
  cpfCnpj: '111.222.333-44',
  email: 'maria@test.com',
  status: 'ACTIVE',
  debtAmount: '2500.00',
  debtDate: new Date('2025-03-01'),
  originalPurchaseAmount: null,
  purchaseDate: null,
  installmentAmount: null,
  defaultStartDate: null,
  accruedInterest: null,
  penalties: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const mockRepo: Partial<DebtorsRepository> = {
  create: jest.fn().mockResolvedValue(mockCreatedDebtor),
};

const mockNotifications: Partial<NotificationsService> = {
  notifyManagers: jest.fn().mockResolvedValue(undefined),
};

describe('CreateDebtorsUseCase', () => {
  let useCase: CreateDebtorsUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    useCase = new CreateDebtorsUseCase(mockRepo as DebtorsRepository, mockNotifications as NotificationsService);
  });

  it('cria devedor e retorna resposta mapeada', async () => {
    const dto = { name: 'Maria Souza', cpfCnpj: '111.222.333-44', email: 'maria@test.com' };
    const result = await useCase.execute(dto as any, 'usr-001');

    expect(mockRepo.create).toHaveBeenCalledWith(expect.objectContaining({
      name: 'Maria Souza',
      cpfCnpj: '111.222.333-44',
      createdById: 'usr-001',
    }));
    expect(result.status).toBe('ativo');
    expect(result.debtAmount).toBe(2500);
  });

  it('converte status frontend para Prisma ao persistir', async () => {
    const dto = { name: 'Test', cpfCnpj: '000', status: 'em_negociacao' };
    await useCase.execute(dto as any, 'usr-001');

    expect(mockRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'IN_NEGOTIATION' }),
    );
  });

  it('não envia status quando ausente no DTO', async () => {
    const dto = { name: 'Test', cpfCnpj: '000' };
    await useCase.execute(dto as any, 'usr-001');

    const call = (mockRepo.create as jest.Mock).mock.calls[0][0];
    expect(call.status).toBeUndefined();
  });

  it('converte datas string para objetos Date', async () => {
    const dto = {
      name: 'Test',
      cpfCnpj: '000',
      debtDate: '2025-06-15',
      purchaseDate: '2024-12-01',
    };
    await useCase.execute(dto as any, 'usr-001');

    const call = (mockRepo.create as jest.Mock).mock.calls[0][0];
    expect(call.debtDate).toBeInstanceOf(Date);
    expect(call.purchaseDate).toBeInstanceOf(Date);
  });
});
