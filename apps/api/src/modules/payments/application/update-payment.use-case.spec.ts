import { NotFoundException } from '@nestjs/common';
import { UpdatePaymentUseCase } from './update-payment.use-case';
import { PaymentsRepository } from '../infra/payments.repository';
import { NotificationsService } from '../../notifications/application/notifications.service';

const mockExisting = {
  id: 'pay-001',
  amount: '1000.00',
  status: 'PENDING',
  nome: 'Carlos',
  link: 'https://pay.example.com',
  createdAt: new Date(),
  updatedAt: new Date(),
};

const mockUpdated = { ...mockExisting, amount: '1200.00', status: 'PAID' };

const mockRepo: Partial<PaymentsRepository> = {
  findById: jest.fn(),
  update: jest.fn().mockResolvedValue(mockUpdated),
};

const mockNotifications: Partial<NotificationsService> = {
  notifyManagers: jest.fn().mockResolvedValue(undefined),
};

describe('UpdatePaymentUseCase', () => {
  let useCase: UpdatePaymentUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    useCase = new UpdatePaymentUseCase(mockRepo as PaymentsRepository, mockNotifications as NotificationsService);
    (mockRepo.findById as jest.Mock).mockResolvedValue(mockExisting);
  });

  it('atualiza pagamento e retorna resposta mapeada', async () => {
    const result = await useCase.execute('pay-001', { valor: 1200, status: 'pago' } as any);

    expect(mockRepo.update).toHaveBeenCalledWith(
      'pay-001',
      expect.objectContaining({ amount: 1200, status: 'PAID' }),
    );
    expect(result.valor).toBe(1200);
    expect(result.status).toBe('pago');
  });

  it('lança NotFoundException quando pagamento não existe', async () => {
    (mockRepo.findById as jest.Mock).mockResolvedValue(null);

    await expect(useCase.execute('pay-999', {})).rejects.toThrow(NotFoundException);
  });

  it('converte status frontend para Prisma', async () => {
    await useCase.execute('pay-001', { status: 'cancelado' } as any);

    expect(mockRepo.update).toHaveBeenCalledWith(
      'pay-001',
      expect.objectContaining({ status: 'CANCELLED' }),
    );
  });

  it('converte expiresAt string para objeto Date', async () => {
    await useCase.execute('pay-001', { expiresAt: '2025-12-31' } as any);

    const call = (mockRepo.update as jest.Mock).mock.calls[0][1];
    expect(call.expiresAt).toBeInstanceOf(Date);
  });

  it('converte paidAt string para objeto Date', async () => {
    await useCase.execute('pay-001', { paidAt: '2025-06-20' } as any);

    const call = (mockRepo.update as jest.Mock).mock.calls[0][1];
    expect(call.paidAt).toBeInstanceOf(Date);
  });

  it('não inclui campos ausentes no objeto de atualização', async () => {
    await useCase.execute('pay-001', { valor: 500 } as any);

    const call = (mockRepo.update as jest.Mock).mock.calls[0][1];
    expect(call.status).toBeUndefined();
    expect(call.expiresAt).toBeUndefined();
    expect(call.nome).toBeUndefined();
  });
});
