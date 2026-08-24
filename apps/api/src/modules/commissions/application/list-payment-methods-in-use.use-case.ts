import { Injectable } from '@nestjs/common';
import { CommissionsRepository } from '../infra/commissions.repository';

/**
 * Alimenta o select de forma de pagamento no cadastro de regra de comissão.
 *
 * Devolve só as formas que de fato aparecem em títulos financeiros — é contra elas
 * que a regra é casada. Antes o campo era texto livre, o que permitiu cadastrar
 * `"PIx"` e `"aaaaaaaaa"`: regras que nunca casariam com pagamento nenhum.
 */
@Injectable()
export class ListPaymentMethodsInUseUseCase {
  constructor(private readonly repo: CommissionsRepository) {}

  execute(): Promise<string[]> {
    return this.repo.findPaymentMethodsInUse();
  }
}
