import { CreatePaymentsUseCase } from './create-payments.use-case';
import { PaymentsRepository } from '../infra/payments.repository';

const mockCreatedPayment = {
  id: 'pay-001',
  negotiationId: 'neg-001',
  paymentPlanInstallmentId: 'ppi-001',
  nome: 'João Silva',
  link: 'https://pay.example.com/abc',
  amount: '1500.00',
  paymentMethod: 'pix',
  status: 'PENDING',
  createdById: 'usr-001',
  expiresAt: new Date('2025-07-01'),
  paidAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const mockRepo: Partial<PaymentsRepository> = {
  create: jest.fn().mockResolvedValue(mockCreatedPayment),
};

describe('CreatePaymentsUseCase', () => {
  let useCase: CreatePaymentsUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    useCase = new CreatePaymentsUseCase(mockRepo as PaymentsRepository);
  });

  it('cria pagamento e retorna resposta mapeada', async () => {
    const dto = {
      negotiationId: 'neg-001',
      paymentPlanInstallmentId: 'ppi-001',
      link: 'https://pay.example.com/abc',
      valor: 1500,
    };

    const result = await useCase.execute(dto as any, 'usr-001');

    expect(mockRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        negotiationId: 'neg-001',
        paymentPlanInstallmentId: 'ppi-001',
        amount: 1500,
        createdById: 'usr-001',
      }),
    );
    expect(result.valor).toBe(1500);
    expect(result.status).toBe('pendente');
    expect('amount' in result).toBe(false);
  });

  it('converte status frontend para Prisma ao persistir', async () => {
    const dto = { negotiationId: 'neg-001', link: 'x', valor: 100, status: 'pago' };
    await useCase.execute(dto as any, 'usr-001');

    expect(mockRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'PAID' }),
    );
  });

  it('converte expiresAt string para objeto Date', async () => {
    const dto = {
      negotiationId: 'neg-001',
      link: 'x',
      valor: 100,
      expiresAt: '2025-07-01',
    };
    await useCase.execute(dto as any, 'usr-001');

    const call = (mockRepo.create as jest.Mock).mock.calls[0][0];
    expect(call.expiresAt).toBeInstanceOf(Date);
  });

  it('não envia status quando ausente no DTO', async () => {
    const dto = { negotiationId: 'neg-001', link: 'x', valor: 100 };
    await useCase.execute(dto as any, 'usr-001');

    const call = (mockRepo.create as jest.Mock).mock.calls[0][0];
    expect(call.status).toBeUndefined();
  });

  it('não envia expiresAt quando ausente no DTO', async () => {
    const dto = { negotiationId: 'neg-001', link: 'x', valor: 100 };
    await useCase.execute(dto as any, 'usr-001');

    const call = (mockRepo.create as jest.Mock).mock.calls[0][0];
    expect(call.expiresAt).toBeUndefined();
  });
});
