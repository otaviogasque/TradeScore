import { randomUUID } from 'crypto';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { ReceiptsRepository } from '../infra/receipts.repository';
import { S3StorageProvider } from '../infra/s3-storage.provider';
import { CreateReceiptDto } from '../presentation/create-receipt.dto';
import { toReceiptResponse } from '../domain/receipts.entity';
import { validateReceiptFile } from '../domain/receipt-file-rules';
import { CustomersRepository } from '../../customers/infra/customers.repository';
import { assertInstallmentVisible, assertNegotiationOwner } from './receipt-scope';

@Injectable()
export class CreateReceiptsUseCase {
  constructor(
    private readonly receiptsRepository: ReceiptsRepository,
    private readonly s3: S3StorageProvider,
    private readonly customersRepository: CustomersRepository,
  ) {}

  // scopeToCreatedById: preenchido só para OPERATOR (ver ReceiptsController) —
  // o mesmo escopo da listagem, para ninguém anexar comprovante em negociação
  // ou parcela de outra carteira (ver receipt-scope.ts).
  async execute(dto: CreateReceiptDto, uploadedById?: string, scopeToCreatedById?: string) {
    if (!dto.negotiationId === !dto.installmentId) {
      throw new BadRequestException('Informe a negociação OU a parcela do comprovante (exatamente uma).');
    }
    if (dto.negotiationId) {
      await assertNegotiationOwner(this.receiptsRepository, dto.negotiationId, scopeToCreatedById);
    }
    if (dto.installmentId) {
      await assertInstallmentVisible(
        this.receiptsRepository,
        this.customersRepository,
        dto.installmentId,
        scopeToCreatedById,
      );
    }
    // Comprovante de parcela serve para dar baixa em parcela ainda em aberto. Paga,
    // renegociada ou cancelada já tem quem responda por ela.
    if (dto.installmentId) {
      const installment = await this.receiptsRepository.findInstallment(dto.installmentId);
      if (!installment) throw new NotFoundException(`Parcela com ID ${dto.installmentId} não encontrada`);
      if (!OPEN_INSTALLMENT_STATUSES.includes(installment.status)) {
        throw new ConflictException('Só é possível enviar comprovante de parcela em aberto (pendente ou vencida).');
      }
    }

    // Extensão, tipo, tamanho e conteúdo — ver receipt-file-rules.ts.
    const { mimeType, buffer } = validateReceiptFile(dto.fileUrl, dto.fileName);

    // Sem S3 configurado (ex.: dev local), mantém o comportamento antigo — guarda
    // o data URI inteiro no banco — em vez de quebrar o upload. Ver
    // ListReceiptsUseCase, que reconhece os dois formatos na leitura.
    let fileUrl = dto.fileUrl;
    if (this.s3.isConfigured()) {
      const folder = dto.negotiationId ?? `installments/${dto.installmentId}`;
      const key = `receipts/${folder}/${randomUUID()}-${sanitizeFileName(dto.fileName)}`;
      // Os bytes que foram conferidos, não uma nova decodificação do texto.
      await this.s3.upload(buffer, key, mimeType);
      fileUrl = key;
    }

    // uploadedById nunca era gravado: o controller não repassava o usuário.
    const receipt = await this.receiptsRepository.create({
      ...dto,
      fileUrl,
      mimeType,
      ...(uploadedById && { uploadedById }),
    });
    return toReceiptResponse(receipt);
  }
}

const OPEN_INSTALLMENT_STATUSES = ['PENDING', 'OVERDUE'];

// Nome de arquivo vem do cliente — nunca usar direto numa key do S3. Chaves do S3
// não têm conceito real de diretório (".." não "escapa" de nada), mas colapsa
// sequências de ".." mesmo assim para manter a key legível e sem ambiguidade.
function sanitizeFileName(fileName: string): string {
  return fileName
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/\.{2,}/g, '_')
    .slice(-100);
}
