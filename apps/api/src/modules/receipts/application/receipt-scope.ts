import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { ReceiptsRepository } from '../infra/receipts.repository';
import { CustomersRepository } from '../../customers/infra/customers.repository';

/**
 * O que um OPERATOR alcança em comprovantes. Quem chama passa `operatorId`
 * só para OPERATOR (ADMIN/DEV/MANAGER chegam com undefined e não são escopados).
 *
 * - Comprovante de NEGOCIAÇÃO: só da negociação que ele criou, a mesma regra de
 *   GET /negotiations/:id.
 * - Comprovante de PARCELA (ou filtro por aluno): só de aluno que ele enxerga,
 *   a mesma regra de GET /customers/:id (CustomersRepository.findByIdScoped).
 *   Aluno fora do escopo responde 404, como em clientes: para o operador, o
 *   cliente alheio não existe.
 *
 * Antes (auditoria de 21/12/2026) a listagem por customerId/installmentId e o
 * envio (POST /receipts) não tinham escopo nenhum: qualquer autenticado listava
 * comprovantes de qualquer aluno, com a URL do arquivo resolvida, e anexava
 * comprovante a negociação ou parcela de outra carteira.
 */
export async function assertNegotiationOwner(
  receipts: ReceiptsRepository,
  negotiationId: string,
  operatorId?: string,
): Promise<void> {
  if (!operatorId) return;
  const ownerId = await receipts.findNegotiationOwnerId(negotiationId);
  if (!ownerId) throw new NotFoundException(`Negociação com ID ${negotiationId} não encontrada`);
  if (ownerId !== operatorId) throw new ForbiddenException('Acesso negado: negociação de outro operador');
}

export async function assertCustomerVisible(
  customers: CustomersRepository,
  customerId: string,
  operatorId?: string,
): Promise<void> {
  if (!operatorId) return;
  const visivel = await customers.findByIdScoped(customerId, operatorId);
  if (!visivel) throw new NotFoundException('Cliente não encontrado');
}

export async function assertInstallmentVisible(
  receipts: ReceiptsRepository,
  customers: CustomersRepository,
  installmentId: string,
  operatorId?: string,
): Promise<void> {
  if (!operatorId) return;
  const customerId = await receipts.findInstallmentCustomerId(installmentId);
  if (!customerId) throw new NotFoundException(`Parcela com ID ${installmentId} não encontrada`);
  await assertCustomerVisible(customers, customerId, operatorId);
}
