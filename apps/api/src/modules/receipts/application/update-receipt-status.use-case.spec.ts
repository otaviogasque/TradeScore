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
  // Comprovante de negociação (sem installmentId): o fluxo de sempre.
  findById: jest.fn().mockResolvedValue({ id: 'rec-001', status: 'PENDING', negotiationId: 'neg-001', installmentId: null }),
  validateInstallmentReceipt: jest.fn(),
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

  it('validar comprovante de negociação avisa a renegociação (pode ser a entrada); rejeitar não', async () => {
    const events = { emitReceiptValidated: jest.fn() };
    const comEventos = new UpdateReceiptStatusUseCase(mockRepo as ReceiptsRepository, events as any);

    await comEventos.execute('rec-001', 'validado');
    expect(events.emitReceiptValidated).toHaveBeenCalledWith('neg-001');

    events.emitReceiptValidated.mockClear();
    await comEventos.execute('rec-001', 'rejeitado');
    expect(events.emitReceiptValidated).not.toHaveBeenCalled();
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

  describe('comprovante de parcela', () => {
    const daParcela = (status = 'PENDING') => ({ id: 'rec-002', status, negotiationId: null, installmentId: 'inst-1' });

    it('validar dá baixa na parcela (transação do repositório), sem o updateStatus simples', async () => {
      (mockRepo.findById as jest.Mock).mockResolvedValueOnce(daParcela());
      (mockRepo.validateInstallmentReceipt as jest.Mock).mockResolvedValueOnce({ ...daParcela('VALIDATED') });

      const result = await useCase.execute('rec-002', 'validado');

      expect(mockRepo.validateInstallmentReceipt).toHaveBeenCalledWith('rec-002', 'inst-1');
      expect(mockRepo.updateStatus).not.toHaveBeenCalled();
      expect(result.status).toBe('validado');
    });

    it('rejeitar só muda o status do comprovante', async () => {
      (mockRepo.findById as jest.Mock).mockResolvedValueOnce(daParcela());

      await useCase.execute('rec-002', 'rejeitado');

      expect(mockRepo.validateInstallmentReceipt).not.toHaveBeenCalled();
      expect(mockRepo.updateStatus).toHaveBeenCalledWith('rec-002', 'REJECTED');
    });

    it('já validado não muda mais (a parcela já foi baixada)', async () => {
      (mockRepo.findById as jest.Mock).mockResolvedValueOnce(daParcela('VALIDATED'));

      await expect(useCase.execute('rec-002', 'rejeitado')).rejects.toThrow(/já foi validado/);
      expect(mockRepo.updateStatus).not.toHaveBeenCalled();
    });

    it('comprovante inexistente: 404', async () => {
      (mockRepo.findById as jest.Mock).mockResolvedValueOnce(null);
      await expect(useCase.execute('rec-x', 'validado')).rejects.toThrow();
    });
  });
});
