import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { ListReceiptsUseCase } from './list-receipts.use-case';
import { ReceiptsRepository } from '../infra/receipts.repository';
import { S3StorageProvider } from '../infra/s3-storage.provider';

const mockRepo: Partial<ReceiptsRepository> = {
  findAll: jest.fn(),
  findNegotiationOwnerId: jest.fn(),
};

const mockS3: Partial<S3StorageProvider> = {
  getSignedUrl: jest.fn(),
};

// findAll agora devolve { data, total } (paginado) — helper pra montar isso.
const paged = (rows: any[], total = rows.length) => ({ data: rows, total });

describe('ListReceiptsUseCase', () => {
  let useCase: ListReceiptsUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    useCase = new ListReceiptsUseCase(mockRepo as ReceiptsRepository, mockS3 as S3StorageProvider);
  });

  it('mantém um data URI legado como está, sem tentar assinar', async () => {
    (mockRepo.findAll as jest.Mock).mockResolvedValue(paged([
      { id: 'r1', status: 'PENDING', fileUrl: 'data:application/pdf;base64,JVBERi0=' },
    ]));

    const result = await useCase.execute();

    expect(result.data[0].fileUrl).toBe('data:application/pdf;base64,JVBERi0=');
    expect(mockS3.getSignedUrl).not.toHaveBeenCalled();
  });

  it('mantém uma URL http já resolvida como está', async () => {
    (mockRepo.findAll as jest.Mock).mockResolvedValue(paged([
      { id: 'r1', status: 'PENDING', fileUrl: 'https://example.com/x.pdf' },
    ]));

    const result = await useCase.execute();

    expect(result.data[0].fileUrl).toBe('https://example.com/x.pdf');
    expect(mockS3.getSignedUrl).not.toHaveBeenCalled();
  });

  it('gera uma URL assinada para uma key do S3', async () => {
    (mockRepo.findAll as jest.Mock).mockResolvedValue(paged([
      { id: 'r1', status: 'PENDING', fileUrl: 'receipts/neg-1/abc-comprovante.pdf' },
    ]));
    (mockS3.getSignedUrl as jest.Mock).mockResolvedValue('https://signed.example.com/x');

    const result = await useCase.execute();

    expect(mockS3.getSignedUrl).toHaveBeenCalledWith('receipts/neg-1/abc-comprovante.pdf');
    expect(result.data[0].fileUrl).toBe('https://signed.example.com/x');
  });

  it('resolve várias URLs em paralelo, mantendo a ordem original', async () => {
    (mockRepo.findAll as jest.Mock).mockResolvedValue(paged([
      { id: 'r1', status: 'PENDING', fileUrl: 'receipts/a.pdf' },
      { id: 'r2', status: 'VALIDATED', fileUrl: 'data:application/pdf;base64,xyz' },
      { id: 'r3', status: 'REJECTED', fileUrl: 'receipts/c.pdf' },
    ]));
    (mockS3.getSignedUrl as jest.Mock).mockImplementation((key: string) => Promise.resolve(`signed:${key}`));

    const result = await useCase.execute();

    expect(result.data.map((r: any) => r.id)).toEqual(['r1', 'r2', 'r3']);
    expect(result.data[0].fileUrl).toBe('signed:receipts/a.pdf');
    expect(result.data[1].fileUrl).toBe('data:application/pdf;base64,xyz');
    expect(result.data[2].fileUrl).toBe('signed:receipts/c.pdf');
  });

  it('repassa negotiationId/status/página/limite ao repositório', async () => {
    (mockRepo.findAll as jest.Mock).mockResolvedValue(paged([]));

    await useCase.execute('neg-1', 'pendente', 2, 50);

    expect(mockRepo.findAll).toHaveBeenCalledWith('neg-1', 'pendente', 2, 50);
  });

  it('retorna metadados de paginação (total/página/totalPages)', async () => {
    (mockRepo.findAll as jest.Mock).mockResolvedValue(paged(
      [{ id: 'r1', status: 'PENDING', fileUrl: 'https://x/1.pdf' }],
      130,
    ));

    const result = await useCase.execute('neg-1', undefined, 2, 25);

    expect(result.total).toBe(130);
    expect(result.page).toBe(2);
    expect(result.limit).toBe(25);
    expect(result.totalPages).toBe(6);
  });

  // Escopo por dono: sem ele, o id de uma negociação alheia devolvia os
  // comprovantes dela com a URL do arquivo já resolvida (o modal do operador é o
  // único consumidor de GET /receipts?negotiationId=X).
  describe('escopo por dono da negociação (OPERATOR)', () => {
    beforeEach(() => {
      (mockRepo.findAll as jest.Mock).mockResolvedValue(paged([]));
    });

    it('lista quando a negociação é do próprio operador', async () => {
      (mockRepo.findNegotiationOwnerId as jest.Mock).mockResolvedValue('user-1');

      await useCase.execute('neg-1', undefined, 1, 25, 'user-1');

      expect(mockRepo.findAll).toHaveBeenCalledWith('neg-1', undefined, 1, 25);
    });

    it('recusa quando a negociação é de outro operador, sem consultar comprovantes', async () => {
      (mockRepo.findNegotiationOwnerId as jest.Mock).mockResolvedValue('user-2');

      await expect(useCase.execute('neg-1', undefined, 1, 25, 'user-1')).rejects.toThrow(
        ForbiddenException,
      );
      expect(mockRepo.findAll).not.toHaveBeenCalled();
    });

    it('lança NotFoundException quando a negociação não existe (ou foi descartada)', async () => {
      (mockRepo.findNegotiationOwnerId as jest.Mock).mockResolvedValue(null);

      await expect(useCase.execute('neg-1', undefined, 1, 25, 'user-1')).rejects.toThrow(
        NotFoundException,
      );
      expect(mockRepo.findAll).not.toHaveBeenCalled();
    });

    it('não escopa ADMIN/DEV/MANAGER (chamam sem scopeToCreatedById)', async () => {
      await useCase.execute('neg-1', undefined, 1, 25, undefined);

      expect(mockRepo.findNegotiationOwnerId).not.toHaveBeenCalled();
      expect(mockRepo.findAll).toHaveBeenCalledWith('neg-1', undefined, 1, 25);
    });
  });
});
