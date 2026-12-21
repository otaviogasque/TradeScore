import { Injectable } from '@nestjs/common';
import { ReceiptsRepository } from '../infra/receipts.repository';
import { S3StorageProvider } from '../infra/s3-storage.provider';
import { toReceiptResponse } from '../domain/receipts.entity';
import { CustomersRepository } from '../../customers/infra/customers.repository';
import { assertCustomerVisible, assertInstallmentVisible, assertNegotiationOwner } from './receipt-scope';

@Injectable()
export class ListReceiptsUseCase {
  constructor(
    private readonly receiptsRepository: ReceiptsRepository,
    private readonly s3: S3StorageProvider,
    private readonly customersRepository: CustomersRepository,
  ) {}

  // scopeToCreatedById: preenchido só para OPERATOR (ver ReceiptsController) —
  // sem ele, o id de uma negociação alheia devolvia os comprovantes dela com a
  // URL do arquivo já resolvida. Mesma regra de GetNegotiationUseCase, para as
  // duas telas concordarem sobre o que o operador enxerga.
  async execute(
    negotiationId?: string,
    status?: string,
    page = 1,
    limit = 25,
    scopeToCreatedById?: string,
    filters: { installmentId?: string; customerId?: string } = {},
  ) {
    // Cada filtro informado passa pelo escopo — ver receipt-scope.ts.
    if (negotiationId) {
      await assertNegotiationOwner(this.receiptsRepository, negotiationId, scopeToCreatedById);
    }
    if (filters.customerId) {
      await assertCustomerVisible(this.customersRepository, filters.customerId, scopeToCreatedById);
    }
    if (filters.installmentId) {
      await assertInstallmentVisible(
        this.receiptsRepository,
        this.customersRepository,
        filters.installmentId,
        scopeToCreatedById,
      );
    }
    const { data: receipts, total } = filters.installmentId || filters.customerId
      ? await this.receiptsRepository.findAll(negotiationId, status, page, limit, filters)
      : await this.receiptsRepository.findAll(negotiationId, status, page, limit);
    const withResolvedUrls = await Promise.all(
      receipts.map(async (receipt) => ({ ...receipt, fileUrl: await this.resolveFileUrl(receipt.fileUrl) })),
    );
    return { data: withResolvedUrls.map(toReceiptResponse), total, page, limit, totalPages: Math.ceil(total / limit) || 1 };
  }

  // fileUrl guarda o data URI completo (registros antigos, ou quando o S3 não
  // está configurado — ver CreateReceiptsUseCase) OU uma key do S3 (registros
  // novos com S3 configurado). Só a key precisa virar uma URL assinada agora.
  private async resolveFileUrl(stored: string): Promise<string> {
    if (stored.startsWith('data:') || stored.startsWith('http')) return stored;
    return this.s3.getSignedUrl(stored);
  }
}
