import { CreateReceiptsUseCase } from './create-receipts.use-case';
import { ReceiptsRepository } from '../infra/receipts.repository';

const mockCreatedReceipt = {
  id: 'rec-001',
  paymentId: 'pay-001',
  negotiationId: 'neg-001',
  url: 'https://s3.example.com/receipt.pdf',
  status: 'PENDING',
  uploadedById: 'usr-001',
  createdAt: new Date(),
  updatedAt: new Date(),
};

const mockRepo: Partial<ReceiptsRepository> = {
  create: jest.fn().mockResolvedValue(mockCreatedReceipt),
};

describe('CreateReceiptsUseCase', () => {
  let useCase: CreateReceiptsUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    useCase = new CreateReceiptsUseCase(mockRepo as ReceiptsRepository);
  });

  it('cria comprovante e retorna resposta mapeada', async () => {
    const dto = {
      paymentId: 'pay-001',
      negotiationId: 'neg-001',
      url: 'https://s3.example.com/receipt.pdf',
      uploadedById: 'usr-001',
    };

    const result = await useCase.execute(dto as any);

    expect(mockRepo.create).toHaveBeenCalledWith(dto);
    expect(result.id).toBe('rec-001');
    expect(result.status).toBe('pendente');
  });

  it('repassa o DTO ao repositório sem transformação', async () => {
    const dto = { paymentId: 'pay-002', url: 'https://example.com/x.jpg' };

    await useCase.execute(dto as any);

    expect(mockRepo.create).toHaveBeenCalledWith(dto);
  });
});
