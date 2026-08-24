import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AddressesRepository, AddressInput } from '../infra/addresses.repository';

/**
 * CRUD de endereços de um cliente.
 *
 * Todas as operações que recebem um id de endereço checam se ele pertence ao
 * `customerId` da rota. Sem isso, `PUT /customers/A/addresses/:id` com o id de um
 * endereço do cliente B editaria o endereço de B — a rota parece escopada, mas o id
 * é global.
 */
@Injectable()
export class ManageAddressesUseCase {
  constructor(private readonly repo: AddressesRepository) {}

  list(customerId: string) {
    return this.repo.findByCustomer(customerId);
  }

  create(customerId: string, data: AddressInput) {
    return this.repo.create(customerId, data);
  }

  async update(customerId: string, id: string, data: AddressInput) {
    await this.assertBelongsTo(customerId, id);
    return this.repo.update(id, data);
  }

  async setPrimary(customerId: string, id: string) {
    await this.assertBelongsTo(customerId, id);
    return this.repo.setPrimary(id);
  }

  async remove(customerId: string, id: string) {
    await this.assertBelongsTo(customerId, id);
    return this.repo.softDelete(id);
  }

  private async assertBelongsTo(customerId: string, id: string) {
    const address = await this.repo.findById(id);
    if (!address) throw new NotFoundException('Endereço não encontrado');
    if (address.customerId !== customerId) {
      throw new ForbiddenException('Endereço não pertence a este cliente');
    }
  }
}
