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

  // VULN-006: emissão direta com valor livre saiu do alcance do operador.
  it('POST /payments/generate-link exige ADMIN ou DEV', () => {
    expect(Reflect.getMetadata(ROLES_KEY, PaymentsController.prototype.generateLink)).toEqual(['ADMIN', 'DEV']);
  });

  // A listagem segue aberta: o escopo do operador é aplicado no handler (createdById).
  it('GET /payments não declara gate de papel nem de permissão', () => {
    expect(Reflect.getMetadata(ROLES_KEY, PaymentsController.prototype.list)).toBeUndefined();
    expect(Reflect.getMetadata(PERMISSION_KEY, PaymentsController.prototype.list)).toBeUndefined();
  });

  // Antes: "criação continua aberta... o escopo é aplicado no use case". Não era —
  // o use case gravava link com valor, URL e status livres em qualquer negociação.
  it('POST /payments cru não existe mais', () => {
    expect((PaymentsController.prototype as any).create).toBeUndefined();
  });
});
