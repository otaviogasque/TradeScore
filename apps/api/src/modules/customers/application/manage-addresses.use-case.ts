import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AddressesRepository, AddressInput } from '../infra/addresses.repository';
import { CustomersRepository } from '../infra/customers.repository';

/**
 * CRUD de endereços de um cliente.
 *
 * São DUAS verificações independentes, e as duas são necessárias:
 *
 * 1. o endereço pertence ao `customerId` da rota — senão
 *    `PUT /customers/A/addresses/:id` com o id de um endereço do cliente B
 *    editaria o endereço de B, porque a rota parece escopada mas o id é global;
 * 2. o `customerId` está no escopo de quem chamou — senão um operador escreve no
 *    endereço de um cliente de outro operador. Medido em 22/09/2026: as rotas de
 *    endereço eram as únicas do controller sem `@Roles` e sem `@CurrentUser()`,
 *    e um operador gravou endereço em cliente alheio com 201. Como
 *    `GET /customers/:id` é escopado, dava pra escrever no endereço de um
 *    cliente que o operador nem consegue abrir — e o endereço é para onde o
 *    boleto vai.
 *
 * Ler e escrever usam escopos DIFERENTES, de propósito:
 *
 *   - `list` segue a visibilidade (`findByIdScoped`), que inclui a carteira
 *     livre — o operador precisa ver o cadastro de quem ainda vai puxar pra
 *     negociar;
 *   - as quatro escritas exigem posse (`findByIdOwnedBy`). A carteira livre são
 *     os ~89 mil inadimplentes importados: com o escopo de leitura, qualquer
 *     operador reescreveria o endereço de cobrança de quase toda a base sem
 *     nunca ter negociado com aquelas pessoas.
 */
@Injectable()
export class ManageAddressesUseCase {
  constructor(
    private readonly repo: AddressesRepository,
    private readonly customersRepository: CustomersRepository,
  ) {}

  async list(customerId: string, operatorId?: string) {
    await this.assertVisivel(customerId, operatorId);
    return this.repo.findByCustomer(customerId);
  }

  async create(customerId: string, data: AddressInput, operatorId?: string) {
    await this.assertDono(customerId, operatorId);
    return this.repo.create(customerId, data);
  }

  async update(customerId: string, id: string, data: AddressInput, operatorId?: string) {
    await this.assertDono(customerId, operatorId);
    await this.assertBelongsTo(customerId, id);
    return this.repo.update(id, data);
  }

  async setPrimary(customerId: string, id: string, operatorId?: string) {
    await this.assertDono(customerId, operatorId);
    await this.assertBelongsTo(customerId, id);
    return this.repo.setPrimary(id);
  }

  async remove(customerId: string, id: string, operatorId?: string) {
    await this.assertDono(customerId, operatorId);
    await this.assertBelongsTo(customerId, id);
    return this.repo.softDelete(id);
  }

  /** Leitura: mesma visibilidade do `GET /customers/:id` (inclui carteira livre). */
  private async assertVisivel(customerId: string, operatorId?: string) {
    if (!operatorId) return;
    const customer = await this.customersRepository.findByIdScoped(customerId, operatorId);
    this.assertAchou(customer);
  }

  /** Escrita: só cliente que o operador cadastrou ou está negociando. */
  private async assertDono(customerId: string, operatorId?: string) {
    if (!operatorId) return;
    const customer = await this.customersRepository.findByIdOwnedBy(customerId, operatorId);
    this.assertAchou(customer);
  }

  // 404 e não 403 de propósito: para quem está fora do escopo, o cliente não
  // existe — um 403 confirmaria que aquele UUID é de um cliente real.
  private assertAchou(customer: unknown) {
    if (!customer) throw new NotFoundException('Cliente não encontrado');
  }

  private async assertBelongsTo(customerId: string, id: string) {
    const address = await this.repo.findById(id);
    if (!address) throw new NotFoundException('Endereço não encontrado');
    if (address.customerId !== customerId) {
      throw new ForbiddenException('Endereço não pertence a este cliente');
    }
  }
}
