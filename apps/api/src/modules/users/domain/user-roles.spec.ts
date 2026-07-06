import { UserRole as PrismaUserRole } from '@prisma/client';
import { UserRole, USER_ROLE_LABELS, ROLE_HIERARCHY, hasPermission } from './user-roles';

const ALL_ROLES = Object.values(PrismaUserRole);

// ─── Contratos de completude ───────────────────────────────────────────────────

describe('Contrato: USER_ROLE_LABELS cobre todos os UserRole', () => {
  it.each(ALL_ROLES)('role "%s" tem label definido', (role) => {
    expect(USER_ROLE_LABELS[role as keyof typeof USER_ROLE_LABELS]).toBeDefined();
    expect(USER_ROLE_LABELS[role as keyof typeof USER_ROLE_LABELS].length).toBeGreaterThan(0);
  });
});

describe('Contrato: ROLE_HIERARCHY cobre todos os UserRole', () => {
  it.each(ALL_ROLES)('role "%s" tem nível hierárquico definido', (role) => {
    expect(ROLE_HIERARCHY[role as keyof typeof ROLE_HIERARCHY]).toBeDefined();
    expect(typeof ROLE_HIERARCHY[role as keyof typeof ROLE_HIERARCHY]).toBe('number');
  });
});

// ─── Hierarquia ───────────────────────────────────────────────────────────────

describe('ROLE_HIERARCHY — ordenação', () => {
  it('ADMIN tem o maior nível', () => {
    const max = Math.max(...ALL_ROLES.map(r => ROLE_HIERARCHY[r as keyof typeof ROLE_HIERARCHY]));
    expect(ROLE_HIERARCHY[UserRole.ADMIN]).toBe(max);
  });

  it('OPERATOR tem o menor nível', () => {
    const min = Math.min(...ALL_ROLES.map(r => ROLE_HIERARCHY[r as keyof typeof ROLE_HIERARCHY]));
    expect(ROLE_HIERARCHY[UserRole.OPERATOR]).toBe(min);
  });

  it('ADMIN > DEV > MANAGER > OPERATOR', () => {
    expect(ROLE_HIERARCHY[UserRole.ADMIN]).toBeGreaterThan(ROLE_HIERARCHY[UserRole.DEV]);
    expect(ROLE_HIERARCHY[UserRole.DEV]).toBeGreaterThan(ROLE_HIERARCHY[UserRole.MANAGER]);
    expect(ROLE_HIERARCHY[UserRole.MANAGER]).toBeGreaterThan(ROLE_HIERARCHY[UserRole.OPERATOR]);
  });

  it('todos os níveis são únicos', () => {
    const levels = ALL_ROLES.map(r => ROLE_HIERARCHY[r as keyof typeof ROLE_HIERARCHY]);
    expect(new Set(levels).size).toBe(levels.length);
  });
});

// ─── hasPermission ────────────────────────────────────────────────────────────

describe('hasPermission', () => {
  it('ADMIN tem permissão para todos os outros roles', () => {
    for (const required of ALL_ROLES) {
      expect(hasPermission(UserRole.ADMIN, required as any)).toBe(true);
    }
  });

  it('OPERATOR não tem permissão para nenhum role acima de si', () => {
    const above = ALL_ROLES.filter(r => r !== UserRole.OPERATOR);
    for (const required of above) {
      expect(hasPermission(UserRole.OPERATOR, required as any)).toBe(false);
    }
  });

  it('qualquer role tem permissão para si mesmo', () => {
    for (const role of ALL_ROLES) {
      expect(hasPermission(role as any, role as any)).toBe(true);
    }
  });

  it('DEV tem permissão para MANAGER e OPERATOR mas não para ADMIN', () => {
    expect(hasPermission(UserRole.DEV, UserRole.MANAGER)).toBe(true);
    expect(hasPermission(UserRole.DEV, UserRole.OPERATOR)).toBe(true);
    expect(hasPermission(UserRole.DEV, UserRole.ADMIN)).toBe(false);
  });
});
