import { ListReceiptsUseCase } from './list-receipts.use-case';
import { ReceiptsRepository } from '../infra/receipts.repository';
import { S3StorageProvider } from '../infra/s3-storage.provider';

const mockRepo: Partial<ReceiptsRepository> = {
  findAll: jest.fn(),
};

const mockS3: Partial<S3StorageProvider> = {
  getSignedUrl: jest.fn(),
};

describe('ListReceiptsUseCase', () => {
  let useCase: ListReceiptsUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    useCase = new ListReceiptsUseCase(mockRepo as ReceiptsRepository, mockS3 as S3StorageProvider);
  });

  it('mantém um data URI legado como está, sem tentar assinar', async () => {
    (mockRepo.findAll as jest.Mock).mockResolvedValue([
      { id: 'r1', status: 'PENDING', fileUrl: 'data:application/pdf;base64,JVBERi0=' },
    ]);

    const result = await useCase.execute();

    expect(result[0].fileUrl).toBe('data:application/pdf;base64,JVBERi0=');
    expect(mockS3.getSignedUrl).not.toHaveBeenCalled();
  });

  it('mantém uma URL http já resolvida como está', async () => {
    (mockRepo.findAll as jest.Mock).mockResolvedValue([
      { id: 'r1', status: 'PENDING', fileUrl: 'https://example.com/x.pdf' },
    ]);

    const result = await useCase.execute();

    expect(result[0].fileUrl).toBe('https://example.com/x.pdf');
    expect(mockS3.getSignedUrl).not.toHaveBeenCalled();
  });

  it('gera uma URL assinada para uma key do S3', async () => {
    (mockRepo.findAll as jest.Mock).mockResolvedValue([
      { id: 'r1', status: 'PENDING', fileUrl: 'receipts/neg-1/abc-comprovante.pdf' },
    ]);
    (mockS3.getSignedUrl as jest.Mock).mockResolvedValue('https://signed.example.com/x');

    const result = await useCase.execute();

    expect(mockS3.getSignedUrl).toHaveBeenCalledWith('receipts/neg-1/abc-comprovante.pdf');
    expect(result[0].fileUrl).toBe('https://signed.example.com/x');
  });

  it('resolve várias URLs em paralelo, mantendo a ordem original', async () => {
    (mockRepo.findAll as jest.Mock).mockResolvedValue([
      { id: 'r1', status: 'PENDING', fileUrl: 'receipts/a.pdf' },
      { id: 'r2', status: 'VALIDATED', fileUrl: 'data:application/pdf;base64,xyz' },
      { id: 'r3', status: 'REJECTED', fileUrl: 'receipts/c.pdf' },
    ]);
    (mockS3.getSignedUrl as jest.Mock).mockImplementation((key: string) => Promise.resolve(`signed:${key}`));

    const result = await useCase.execute();

    expect(result.map((r: any) => r.id)).toEqual(['r1', 'r2', 'r3']);
    expect(result[0].fileUrl).toBe('signed:receipts/a.pdf');
    expect(result[1].fileUrl).toBe('data:application/pdf;base64,xyz');
    expect(result[2].fileUrl).toBe('signed:receipts/c.pdf');
  });

  it('repassa negotiationId/status ao repositório', async () => {
    (mockRepo.findAll as jest.Mock).mockResolvedValue([]);

    await useCase.execute('neg-1', 'pendente');

    expect(mockRepo.findAll).toHaveBeenCalledWith('neg-1', 'pendente');
  });
});
