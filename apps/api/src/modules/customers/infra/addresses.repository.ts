import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';

export interface AddressInput {
  label?: string | null;
  street?: string | null;
  number?: string | null;
  complement?: string | null;
  district?: string | null;
  city?: string | null;
  state?: string | null;
  zipCode?: string | null;
  country?: string | null;
}

/**
 * Endereços de cliente.
 *
 * Duas invariantes vivem aqui, e não no use-case, porque as duas exigem transação:
 *
 * 1. Exatamente UM endereço principal por cliente. Há índice único parcial no banco
 *    (`addresses_one_primary_per_customer`), então promover um sem despromover o
 *    outro na MESMA transação viola a constraint.
 *
 * 2. Os 5 campos de endereço em `customers` são espelho do principal. Eles seguem
 *    alimentando o filtro por Cidade/Estado, o export e a listagem — se saíssem de
 *    sincronia, o cliente apareceria filtrado por uma cidade que não é mais a dele.
 */
@Injectable()
export class AddressesRepository {
  constructor(private readonly prisma: PrismaService) {}

  findByCustomer(customerId: string) {
    return this.prisma.address.findMany({
      where: { customerId, deletedAt: null },
      // Principal primeiro; entre os demais, o mais recente antes.
      orderBy: [{ isPrimary: 'desc' }, { createdAt: 'desc' }],
    });
  }

  findById(id: string) {
    return this.prisma.address.findFirst({ where: { id, deletedAt: null } });
  }

  /** Primeiro endereço de um cliente nasce principal — não existe cliente com endereço e sem principal. */
  async create(customerId: string, data: AddressInput) {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.address.count({ where: { customerId, deletedAt: null } });
      const address = await tx.address.create({
        data: { ...data, customerId, isPrimary: existing === 0 },
      });
      if (address.isPrimary) await this.mirrorToCustomer(tx, customerId, address);
      return address;
    });
  }

  async update(id: string, data: AddressInput) {
    return this.prisma.$transaction(async (tx) => {
      const address = await tx.address.update({ where: { id }, data });
      if (address.isPrimary) await this.mirrorToCustomer(tx, address.customerId, address);
      return address;
    });
  }

  /** Despromove o principal atual e promove este, na mesma transação. */
  async setPrimary(id: string) {
    return this.prisma.$transaction(async (tx) => {
      const target = await tx.address.findFirstOrThrow({ where: { id, deletedAt: null } });
      await tx.address.updateMany({
        where: { customerId: target.customerId, isPrimary: true, deletedAt: null },
        data: { isPrimary: false },
      });
      const promoted = await tx.address.update({ where: { id }, data: { isPrimary: true } });
      await this.mirrorToCustomer(tx, promoted.customerId, promoted);
      return promoted;
    });
  }

  /**
   * Soft delete. Se o removido era o principal, promove o mais recente que sobrou —
   * um cliente nunca fica com endereços e nenhum principal. Se não sobrou nenhum,
   * limpa o espelho em `customers`.
   */
  async softDelete(id: string) {
    return this.prisma.$transaction(async (tx) => {
      // Lê ANTES de atualizar: `isPrimary` tem de ser consultado no estado original,
      // porque o próprio update abaixo o zera (para liberar o índice único parcial).
      const before = await tx.address.findFirstOrThrow({ where: { id, deletedAt: null } });

      const deleted = await tx.address.update({
        where: { id },
        data: { deletedAt: new Date(), isPrimary: false },
      });

      if (!before.isPrimary) return deleted;

      const next = await tx.address.findFirst({
        where: { customerId: before.customerId, deletedAt: null },
        orderBy: { createdAt: 'desc' },
      });

      if (next) {
        const promoted = await tx.address.update({ where: { id: next.id }, data: { isPrimary: true } });
        await this.mirrorToCustomer(tx, promoted.customerId, promoted);
      } else {
        await tx.customer.update({
          where: { id: before.customerId },
          data: { address: null, city: null, state: null, zipCode: null, country: null },
        });
      }

      return deleted;
    });
  }

  /**
   * Espelha o principal nos campos legados de `customers`.
   *
   * `address` recebe logradouro + número + complemento juntos porque é assim que a
   * listagem e o export já leem esse campo hoje — a separação por coluna existe em
   * `addresses`, que é a fonte de verdade.
   */
  private async mirrorToCustomer(tx: any, customerId: string, address: AddressInput) {
    const line = [address.street, address.number, address.complement]
      .map((part) => (part ?? '').trim())
      .filter(Boolean)
      .join(', ');
    await tx.customer.update({
      where: { id: customerId },
      data: {
        address: line || null,
        city: address.city ?? null,
        state: address.state ?? null,
        zipCode: address.zipCode ?? null,
        country: address.country ?? null,
      },
    });
  }
}
