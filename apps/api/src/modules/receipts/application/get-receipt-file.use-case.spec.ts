import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { GetReceiptFileUseCase } from './get-receipt-file.use-case';
import { ReceiptsRepository } from '../infra/receipts.repository';
import { S3StorageProvider } from '../infra/s3-storage.provider';

const mockRepo: Partial<ReceiptsRepository> = {
  findById: jest.fn(),
  findNegotiationOwnerId: jest.fn(),
};

const mockS3: Partial<S3StorageProvider> = {
  getSignedUrl: jest.fn(),
};

describe('GetReceiptFileUseCase', () => {
  let useCase: GetReceiptFileUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    useCase = new GetReceiptFileUseCase(mockRepo as ReceiptsRepository, mockS3 as S3StorageProvider);
  });

  it('assina a key do S3 na hora, a cada chamada', async () => {
    (mockRepo.findById as jest.Mock).mockResolvedValue({
      id: 'r1', negotiationId: 'n1', fileUrl: 'receipts/n1/abc.png', fileName: 'print.png', mimeType: 'image/png', deletedAt: null,
    });
    (mockS3.getSignedUrl as jest.Mock).mockResolvedValueOnce('https://signed/1').mockResolvedValueOnce('https://signed/2');

    const primeira = await useCase.execute('r1');
    const segunda = await useCase.execute('r1');

    expect(mockS3.getSignedUrl).toHaveBeenCalledWith('receipts/n1/abc.png');
    expect(primeira).toEqual({ url: 'https://signed/1', fileName: 'print.png', mimeType: 'image/png' });
    expect(segunda.url).toBe('https://signed/2');
  });

  it('devolve data URI legado como está, sem assinar', async () => {
    (mockRepo.findById as jest.Mock).mockResolvedValue({
      id: 'r1', negotiationId: 'n1', fileUrl: 'data:image/png;base64,iVBORw0KGgo=', fileName: 'x.png', mimeType: 'image/png', deletedAt: null,
    });

    const result = await useCase.execute('r1');

    expect(result.url).toBe('data:image/png;base64,iVBORw0KGgo=');
    expect(mockS3.getSignedUrl).not.toHaveBeenCalled();
  });

  it('404 para comprovante inexistente ou excluído', async () => {
    (mockRepo.findById as jest.Mock).mockResolvedValueOnce(null);
    await expect(useCase.execute('nao-existe')).rejects.toThrow(NotFoundException);

    (mockRepo.findById as jest.Mock).mockResolvedValueOnce({ id: 'r1', fileUrl: 'k', deletedAt: new Date() });
    await expect(useCase.execute('r1')).rejects.toThrow(NotFoundException);
  });

  it('operador não abre comprovante de negociação de outro operador', async () => {
    (mockRepo.findById as jest.Mock).mockResolvedValue({ id: 'r1', negotiationId: 'n1', fileUrl: 'k', fileName: 'a.pdf', deletedAt: null });
    (mockRepo.findNegotiationOwnerId as jest.Mock).mockResolvedValue('outro-operador');

    await expect(useCase.execute('r1', 'op-1')).rejects.toThrow(ForbiddenException);
    expect(mockS3.getSignedUrl).not.toHaveBeenCalled();
  });

  it('operador abre comprovante da própria negociação', async () => {
    (mockRepo.findById as jest.Mock).mockResolvedValue({ id: 'r1', negotiationId: 'n1', fileUrl: 'k', fileName: 'a.pdf', deletedAt: null });
    (mockRepo.findNegotiationOwnerId as jest.Mock).mockResolvedValue('op-1');
    (mockS3.getSignedUrl as jest.Mock).mockResolvedValue('https://signed/x');

    await expect(useCase.execute('r1', 'op-1')).resolves.toMatchObject({ url: 'https://signed/x' });
  });

  it('comprovante de parcela não passa pela checagem de dono da negociação', async () => {
    (mockRepo.findById as jest.Mock).mockResolvedValue({ id: 'r1', negotiationId: null, installmentId: 'i1', fileUrl: 'k', fileName: 'a.jpg', deletedAt: null });
    (mockS3.getSignedUrl as jest.Mock).mockResolvedValue('https://signed/y');

    await expect(useCase.execute('r1', 'op-1')).resolves.toMatchObject({ url: 'https://signed/y' });
    expect(mockRepo.findNegotiationOwnerId).not.toHaveBeenCalled();
  });
});
