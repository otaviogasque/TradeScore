import 'reflect-metadata';
import { PaymentsController } from './payments.controller';
import { PERMISSION_KEY } from '../../../shared/decorators/require-permission.decorator';
import { ROLES_KEY } from '../../../shared/decorators/roles.decorator';

// Estes testes olham os metadados dos decorators em vez de chamar o handler:
// o que se quer travar aqui é o gate de autorização da rota, que é o que o
// PermissionsGuard/RolesGuard leem — não o corpo do método.
describe('PaymentsController — gates de autorização', () => {
  // Emitir link de pagamento é exatamente o que generate_links governa em
  // /billing/charges e /checkout-link. Esta rota, mais antiga, não tinha gate:
  // era um caminho alternativo para gerar link sem a permissão.
  it('POST /payments/generate-link exige a permissão generate_links', () => {
    const permission = Reflect.getMetadata(
      PERMISSION_KEY,
      PaymentsController.prototype.generateLink,
    );

    expect(permission).toBe('generate_links');
  });

  it('PUT /payments/:id segue restrito a ADMIN, DEV e MANAGER', () => {
    const roles = Reflect.getMetadata(ROLES_KEY, PaymentsController.prototype.update);

    expect(roles).toEqual(['ADMIN', 'DEV', 'MANAGER']);
  });

  // Listagem e criação continuam abertas a qualquer papel autenticado de
  // propósito — o escopo do operador é aplicado no handler (createdById) e no
  // use case, não por papel.
  it('GET /payments e POST /payments não declaram gate de papel nem de permissão', () => {
    for (const handler of [PaymentsController.prototype.list, PaymentsController.prototype.create]) {
      expect(Reflect.getMetadata(ROLES_KEY, handler)).toBeUndefined();
      expect(Reflect.getMetadata(PERMISSION_KEY, handler)).toBeUndefined();
    }
  });
});
