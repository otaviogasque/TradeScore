import { getEffectivePermissions, hasUserPermission } from './user-permissions';

describe('hasUserPermission', () => {
  it('usa o padrão do papel quando não há customPermissions', () => {
    expect(hasUserPermission({ role: 'OPERATOR' }, 'create_negotiation')).toBe(true);
    expect(hasUserPermission({ role: 'OPERATOR' }, 'manage_users')).toBe(false);
  });

  it('customPermissions restringe além do padrão do papel', () => {
    const admin = { role: 'ADMIN', customPermissions: { delete_negotiation: false } };
    expect(hasUserPermission(admin, 'delete_negotiation')).toBe(false);
    // Chaves não mencionadas continuam no padrão do papel.
    expect(hasUserPermission(admin, 'manage_users')).toBe(true);
  });

  it('customPermissions libera além do padrão do papel', () => {
    const operador = { role: 'OPERATOR', customPermissions: { manage_users: true } };
    expect(hasUserPermission(operador, 'manage_users')).toBe(true);
  });

  it('ignora customPermissions nulo ou com valor não-booleano na chave', () => {
    expect(hasUserPermission({ role: 'OPERATOR', customPermissions: null }, 'manage_users')).toBe(false);
    expect(hasUserPermission({ role: 'OPERATOR', customPermissions: { manage_users: 'yes' as any } }, 'manage_users')).toBe(false);
  });

  it('papel desconhecido nunca tem permissão por padrão', () => {
    expect(hasUserPermission({ role: 'UNKNOWN_ROLE' }, 'create_negotiation')).toBe(false);
  });
});

describe('getEffectivePermissions', () => {
  it('retorna as 6 chaves combinando padrão do papel com overrides', () => {
    const result = getEffectivePermissions({
      role: 'MANAGER',
      customPermissions: { delete_negotiation: true },
    });

    expect(result).toEqual({
      create_negotiation: true,
      generate_links: true,
      mark_adimplente: true,
      delete_negotiation: true, // override
      manage_users: true,
      view_reports: true,
    });
  });
});
