import { UpdateReceiptStatusUseCase } from './update-receipt-status.use-case';
import { ReceiptsRepository } from '../infra/receipts.repository';

const mockUpdatedReceipt = {
  id: 'rec-001',
  status: 'VALIDATED',
  url: 'https://s3.example.com/receipt.pdf',
  updatedAt: new Date(),
};

const mockRepo: Partial<ReceiptsRepository> = {
  updateStatus: jest.fn().mockResolvedValue(mockUpdatedReceipt),
};

describe('UpdateReceiptStatusUseCase', () => {
  let useCase: UpdateReceiptStatusUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    useCase = new UpdateReceiptStatusUseCase(mockRepo as ReceiptsRepository);
  });

  it('atualiza status e retorna resposta mapeada', async () => {
    const result = await useCase.execute('rec-001', 'validado');

    expect(mockRepo.updateStatus).toHaveBeenCalledWith('rec-001', 'VALIDATED');
    expect(result.status).toBe('validado');
  });

  it('converte status "rejeitado" para Prisma corretamente', async () => {
    (mockRepo.updateStatus as jest.Mock).mockResolvedValue({ ...mockUpdatedReceipt, status: 'REJECTED' });

    const result = await useCase.execute('rec-001', 'rejeitado');

    expect(mockRepo.updateStatus).toHaveBeenCalledWith('rec-001', 'REJECTED');
    expect(result.status).toBe('rejeitado');
  });

  it('passa status desconhecido sem transformação', async () => {
    (mockRepo.updateStatus as jest.Mock).mockResolvedValue({ ...mockUpdatedReceipt, status: 'CUSTOM' });

    await useCase.execute('rec-001', 'CUSTOM');

    expect(mockRepo.updateStatus).toHaveBeenCalledWith('rec-001', 'CUSTOM');
  });
});
