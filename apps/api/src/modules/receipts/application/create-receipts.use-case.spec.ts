import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { CreateReceiptsUseCase } from './create-receipts.use-case';
import { ReceiptsRepository } from '../infra/receipts.repository';
import { S3StorageProvider } from '../infra/s3-storage.provider';
import { CustomersRepository } from '../../customers/infra/customers.repository';

// Arquivos mínimos com a estrutura que receipt-file-rules.ts exige — não só os
// primeiros bytes. Os fixtures antigos eram só a assinatura (9 bytes), e era
// exatamente isso que passava sem ser um arquivo de verdade.
import { RECEIPT_FIXTURES } from '../domain/receipt-file-fixtures';

const MAGIC = {
  jpeg: RECEIPT_FIXTURES.jpeg().toString('base64'),
  png: RECEIPT_FIXTURES.png().toString('base64'),
  pdf: RECEIPT_FIXTURES.pdf().toString('base64'),
  docx: RECEIPT_FIXTURES.docx().toString('base64'),
  svg: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script>'.padEnd(120, ' ')).toString('base64'),
};

const toDataUri = (type: string, data: string) => `data:${type};base64,${data}`;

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
  findInstallment: jest.fn().mockResolvedValue({ id: 'inst-1', status: 'OVERDUE' }),
  findNegotiationOwnerId: jest.fn(),
  findInstallmentCustomerId: jest.fn(),
};

const mockCustomers: Partial<CustomersRepository> = {
  findByIdScoped: jest.fn(),
};

const mockS3: Partial<S3StorageProvider> = {
  isConfigured: jest.fn().mockReturnValue(false),
  upload: jest.fn(),
};

describe('CreateReceiptsUseCase', () => {
  let useCase: CreateReceiptsUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    (mockS3.isConfigured as jest.Mock).mockReturnValue(false);
    useCase = new CreateReceiptsUseCase(
      mockRepo as ReceiptsRepository,
      mockS3 as S3StorageProvider,
      mockCustomers as CustomersRepository,
    );
  });

  // ─── Tipos válidos ───────────────────────────────────────────────────────────

  it('aceita PDF com magic bytes corretos e persiste com mimeType extraído', async () => {
    const dto = {
      negotiationId: 'neg-001',
      fileUrl: toDataUri('application/pdf', MAGIC.pdf),
      fileName: 'comprovante.pdf',
    };

    const result = await useCase.execute(dto as any);

    expect(mockRepo.create).toHaveBeenCalledWith({ ...dto, mimeType: 'application/pdf' });
    expect(result.id).toBe('rec-001');
    expect(result.status).toBe('pendente');
  });

  // 09/11/2026: observação de quem envia, para quem valida.
  it('grava a observação junto com o comprovante', async () => {
    const dto = {
      negotiationId: 'neg-001',
      fileUrl: toDataUri('application/pdf', MAGIC.pdf),
      fileName: 'comprovante.pdf',
      notes: 'Pagou R$ 300 de R$ 498,11 — abatimento autorizado',
    };

    await useCase.execute(dto as any);

    expect(mockRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({ notes: 'Pagou R$ 300 de R$ 498,11 — abatimento autorizado' }),
    );
  });

  it('aceita JPEG com magic bytes corretos', async () => {
    const dto = {
      negotiationId: 'neg-001',
      fileUrl: toDataUri('image/jpeg', MAGIC.jpeg),
      fileName: 'foto.jpg',
    };

    await useCase.execute(dto as any);

    expect(mockRepo.create).toHaveBeenCalledWith({ ...dto, mimeType: 'image/jpeg' });
  });

  it('aceita PNG com magic bytes corretos', async () => {
    const dto = {
      negotiationId: 'neg-001',
      fileUrl: toDataUri('image/png', MAGIC.png),
      fileName: 'captura.png',
    };

    await useCase.execute(dto as any);

    expect(mockRepo.create).toHaveBeenCalledWith({ ...dto, mimeType: 'image/png' });
  });

  it('aceita DOCX com magic bytes corretos', async () => {
    const dto = {
      negotiationId: 'neg-001',
      fileUrl: toDataUri('application/vnd.openxmlformats-officedocument.wordprocessingml.document', MAGIC.docx),
      fileName: 'carta.docx',
    };

    await useCase.execute(dto as any);

    expect(mockRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({ mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }),
    );
  });

  // ─── Conteúdo não corresponde ao MIME declarado (magic bytes inválidos) ──────

  it('rejeita SVG declarado como image/jpeg (conteúdo não corresponde ao tipo)', async () => {
    const dto = {
      negotiationId: 'neg-001',
      fileUrl: toDataUri('image/jpeg', MAGIC.svg),
      fileName: 'malicioso.jpg',
    };

    await expect(useCase.execute(dto as any)).rejects.toThrow(BadRequestException);
    expect(mockRepo.create).not.toHaveBeenCalled();
  });

  it('rejeita conteúdo aleatório declarado como application/pdf', async () => {
    const dto = {
      negotiationId: 'neg-001',
      fileUrl: toDataUri('application/pdf', Buffer.from('not a real pdf').toString('base64')),
      fileName: 'falso.pdf',
    };

    await expect(useCase.execute(dto as any)).rejects.toThrow(BadRequestException);
    expect(mockRepo.create).not.toHaveBeenCalled();
  });

  it('rejeita MIME type desconhecido mesmo com base64 bem formado', async () => {
    const dto = {
      negotiationId: 'neg-001',
      fileUrl: 'data:application/x-executable;base64,TVqQAAM=',
      fileName: 'payload.exe',
    };

    await expect(useCase.execute(dto as any)).rejects.toThrow(BadRequestException);
    expect(mockRepo.create).not.toHaveBeenCalled();
  });

  it('não chama repositório quando magic bytes são inválidos', async () => {
    const dto = {
      negotiationId: 'neg-001',
      fileUrl: toDataUri('image/png', MAGIC.jpeg),
      fileName: 'wrong.png',
    };

    await expect(useCase.execute(dto as any)).rejects.toThrow(BadRequestException);
    expect(mockRepo.create).not.toHaveBeenCalled();
  });

  // ─── S3 configurado ──────────────────────────────────────────────────────────

  it('faz upload pro S3 e persiste a key (não o base64) quando o S3 está configurado', async () => {
    (mockS3.isConfigured as jest.Mock).mockReturnValue(true);
    const dto = {
      negotiationId: 'neg-001',
      fileUrl: toDataUri('application/pdf', MAGIC.pdf),
      fileName: 'comprovante.pdf',
    };

    await useCase.execute(dto as any);

    expect(mockS3.upload).toHaveBeenCalledTimes(1);
    const [buffer, key, contentType] = (mockS3.upload as jest.Mock).mock.calls[0];
    expect(buffer).toBeInstanceOf(Buffer);
    expect(key).toMatch(/^receipts\/neg-001\/.+comprovante\.pdf$/);
    expect(contentType).toBe('application/pdf');

    const createArg = (mockRepo.create as jest.Mock).mock.calls[0][0];
    expect(createArg.fileUrl).toBe(key);
    expect(createArg.fileUrl).not.toContain('base64');
  });

  it('sanitiza o nome do arquivo na key do S3 (sem path traversal)', async () => {
    (mockS3.isConfigured as jest.Mock).mockReturnValue(true);
    const dto = {
      negotiationId: 'neg-001',
      fileUrl: toDataUri('application/pdf', MAGIC.pdf),
      fileName: '../../etc/passwd.pdf',
    };

    await useCase.execute(dto as any);

    const [, key] = (mockS3.upload as jest.Mock).mock.calls[0];
    expect(key).not.toContain('..');
    expect(key).not.toContain('/etc/');
  });

  // ─── Alvo: negociação OU parcela ─────────────────────────────────────────────

  describe('alvo do comprovante', () => {
    const arquivo = { fileUrl: toDataUri('application/pdf', MAGIC.pdf), fileName: 'comprovante.pdf' };

    it('aceita comprovante de parcela em aberto e grava quem enviou', async () => {
      await useCase.execute({ installmentId: 'inst-1', ...arquivo } as any, 'usr-9');

      expect(mockRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ installmentId: 'inst-1', uploadedById: 'usr-9' }),
      );
    });

    it('recusa parcela que não está em aberto', async () => {
      (mockRepo.findInstallment as jest.Mock).mockResolvedValueOnce({ id: 'inst-1', status: 'PAID' });

      await expect(useCase.execute({ installmentId: 'inst-1', ...arquivo } as any)).rejects.toThrow(/parcela em aberto/);
      expect(mockRepo.create).not.toHaveBeenCalled();
    });

    it('recusa sem alvo e com os dois alvos', async () => {
      await expect(useCase.execute({ ...arquivo } as any)).rejects.toThrow(BadRequestException);
      await expect(
        useCase.execute({ negotiationId: 'neg-001', installmentId: 'inst-1', ...arquivo } as any),
      ).rejects.toThrow(BadRequestException);
      expect(mockRepo.create).not.toHaveBeenCalled();
    });
  });

  // ─── Escopo do OPERATOR (auditoria de segurança 21/12/2026) ─────────────────

  describe('escopo do operador', () => {
    const arquivo = { fileUrl: toDataUri('application/pdf', MAGIC.pdf), fileName: 'comprovante.pdf' };

    it('aceita comprovante na negociação do próprio operador', async () => {
      (mockRepo.findNegotiationOwnerId as jest.Mock).mockResolvedValueOnce('op-1');

      await useCase.execute({ negotiationId: 'neg-001', ...arquivo } as any, 'op-1', 'op-1');

      expect(mockRepo.create).toHaveBeenCalled();
    });

    it('recusa comprovante na negociação de outro operador, sem gravar nada', async () => {
      (mockRepo.findNegotiationOwnerId as jest.Mock).mockResolvedValueOnce('op-2');

      await expect(
        useCase.execute({ negotiationId: 'neg-001', ...arquivo } as any, 'op-1', 'op-1'),
      ).rejects.toThrow(ForbiddenException);
      expect(mockRepo.create).not.toHaveBeenCalled();
    });

    it('recusa comprovante em parcela de aluno fora do escopo, sem gravar nada', async () => {
      (mockRepo.findInstallmentCustomerId as jest.Mock).mockResolvedValueOnce('cus-1');
      (mockCustomers.findByIdScoped as jest.Mock).mockResolvedValueOnce(null);

      await expect(
        useCase.execute({ installmentId: 'inst-1', ...arquivo } as any, 'op-1', 'op-1'),
      ).rejects.toThrow(NotFoundException);
      expect(mockCustomers.findByIdScoped).toHaveBeenCalledWith('cus-1', 'op-1');
      expect(mockRepo.create).not.toHaveBeenCalled();
    });

    it('aceita comprovante em parcela de aluno que o operador enxerga', async () => {
      (mockRepo.findInstallmentCustomerId as jest.Mock).mockResolvedValueOnce('cus-1');
      (mockCustomers.findByIdScoped as jest.Mock).mockResolvedValueOnce({ id: 'cus-1' });

      await useCase.execute({ installmentId: 'inst-1', ...arquivo } as any, 'op-1', 'op-1');

      expect(mockRepo.create).toHaveBeenCalled();
    });

    it('não escopa ADMIN/DEV/MANAGER (chamam sem scopeToCreatedById)', async () => {
      await useCase.execute({ negotiationId: 'neg-001', ...arquivo } as any, 'adm-1');

      expect(mockRepo.findNegotiationOwnerId).not.toHaveBeenCalled();
      expect(mockRepo.create).toHaveBeenCalled();
    });
  });
});
