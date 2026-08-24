import { UserRole } from '@prisma/client';
import { ROLE_TO_PRISMA, ROLE_FROM_PRISMA, toUserResponse } from './users.entity';

// Todos os valores do enum Prisma — qualquer role novo aparece aqui automaticamente
const ALL_PRISMA_ROLES = Object.values(UserRole);
const ALL_FRONTEND_ROLES = Object.keys(ROLE_TO_PRISMA);

// ─── Contratos de completude ───────────────────────────────────────────────────

describe('Contrato: ROLE_FROM_PRISMA cobre todos os UserRole do Prisma', () => {
  it.each(ALL_PRISMA_ROLES)('role Prisma "%s" tem mapeamento para frontend', (prismaRole) => {
    expect(ROLE_FROM_PRISMA[prismaRole]).toBeDefined();
  });
});

describe('Contrato: ROLE_TO_PRISMA é inverso perfeito de ROLE_FROM_PRISMA', () => {
  it.each(ALL_PRISMA_ROLES)('round-trip "%s" → frontend → Prisma retorna o valor original', (prismaRole) => {
    const frontend = ROLE_FROM_PRISMA[prismaRole];
    expect(ROLE_TO_PRISMA[frontend]).toBe(prismaRole);
  });
});

// ─── Mapeamentos explícitos ────────────────────────────────────────────────────

describe('ROLE_TO_PRISMA', () => {
  it('mapeia admin → ADMIN', () => expect(ROLE_TO_PRISMA['admin']).toBe('ADMIN'));
  it('mapeia gestor → MANAGER', () => expect(ROLE_TO_PRISMA['gestor']).toBe('MANAGER'));
  it('mapeia operador → OPERATOR', () => expect(ROLE_TO_PRISMA['operador']).toBe('OPERATOR'));
  it('mapeia dev → DEV', () => expect(ROLE_TO_PRISMA['dev']).toBe('DEV'));
});

describe('ROLE_FROM_PRISMA', () => {
  it('mapeia ADMIN → admin', () => expect(ROLE_FROM_PRISMA['ADMIN']).toBe('admin'));
  it('mapeia MANAGER → gestor', () => expect(ROLE_FROM_PRISMA['MANAGER']).toBe('gestor'));
  it('mapeia OPERATOR → operador', () => expect(ROLE_FROM_PRISMA['OPERATOR']).toBe('operador'));
  it('mapeia DEV → dev', () => expect(ROLE_FROM_PRISMA['DEV']).toBe('dev'));
});

// ─── toUserResponse ───────────────────────────────────────────────────────────

describe('toUserResponse', () => {
  const base = {
    id: 'usr-001',
    name: 'João Admin',
    email: 'joao@test.com',
    role: 'ADMIN',
    department: 'TI',
    passwordHash: 'super_secret_hash',
    refreshTokenHash: 'refresh_hash',
    createdAt: new Date(),
  };

  it('remove passwordHash da resposta', () => {
    expect('passwordHash' in toUserResponse(base)).toBe(false);
  });

  it('remove refreshTokenHash da resposta', () => {
    expect('refreshTokenHash' in toUserResponse(base)).toBe(false);
  });

  it.each([
    ['ADMIN', 'admin'],
    ['MANAGER', 'gestor'],
    ['OPERATOR', 'operador'],
    ['DEV', 'dev'],
  ])('converte role Prisma "%s" para frontend "%s"', (prismaRole, expected) => {
    expect(toUserResponse({ ...base, role: prismaRole }).role).toBe(expected);
  });

  it('preserva campos não-sensíveis inalterados', () => {
    const result = toUserResponse(base);
    expect(result.id).toBe('usr-001');
    expect(result.name).toBe('João Admin');
    expect(result.email).toBe('joao@test.com');
    expect(result.department).toBe('TI');
  });

  it('role desconhecido passa através sem alteração', () => {
    expect(toUserResponse({ ...base, role: 'SUPER_ADMIN' }).role).toBe('SUPER_ADMIN');
  });

  it('inclui effectivePermissions com as 6 chaves resolvidas pro papel', () => {
    const result = toUserResponse({ ...base, role: 'OPERATOR' });
    expect(result.effectivePermissions).toEqual({
      create_negotiation: true,
      // Ligada em 14/08/2026: emissão de cobrança (POST /billing/charges e as
      // variantes pix/boleto/card) deixou de ser @Roles('ADMIN','DEV') e passou a
      // exigir esta permissão — quem cria a negociação emite a cobrança dela.
      // Cancelar, estornar e reprocessar tentativa seguem restritos a ADMIN/DEV.
      generate_links: true,
      mark_adimplente: false,
      delete_negotiation: false,
      manage_users: false,
      view_reports: false,
    });
  });

  it('effectivePermissions reflete customPermissions quando presente', () => {
    const result = toUserResponse({ ...base, role: 'OPERATOR', customPermissions: { manage_users: true } });
    expect(result.effectivePermissions.manage_users).toBe(true);
  });
});
