import { ROLE_TO_PRISMA, ROLE_FROM_PRISMA, toUserResponse } from './users.entity';

describe('ROLE_TO_PRISMA', () => {
  it('mapeia todos os roles do frontend para o Prisma', () => {
    expect(ROLE_TO_PRISMA['admin']).toBe('ADMIN');
    expect(ROLE_TO_PRISMA['gestor']).toBe('MANAGER');
    expect(ROLE_TO_PRISMA['operador']).toBe('OPERATOR');
  });
});

describe('ROLE_FROM_PRISMA', () => {
  it('mapeia todos os roles do Prisma para o frontend', () => {
    expect(ROLE_FROM_PRISMA['ADMIN']).toBe('admin');
    expect(ROLE_FROM_PRISMA['MANAGER']).toBe('gestor');
    expect(ROLE_FROM_PRISMA['OPERATOR']).toBe('operador');
  });

  it('mapeamentos são inversos perfeitos entre si', () => {
    for (const [frontend, prisma] of Object.entries(ROLE_TO_PRISMA)) {
      expect(ROLE_FROM_PRISMA[prisma]).toBe(frontend);
    }
  });
});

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
    const result = toUserResponse(base);
    expect('passwordHash' in result).toBe(false);
  });

  it('remove refreshTokenHash da resposta', () => {
    const result = toUserResponse(base);
    expect('refreshTokenHash' in result).toBe(false);
  });

  it('converte role Prisma para frontend', () => {
    expect(toUserResponse(base).role).toBe('admin');
    expect(toUserResponse({ ...base, role: 'MANAGER' }).role).toBe('gestor');
    expect(toUserResponse({ ...base, role: 'OPERATOR' }).role).toBe('operador');
  });

  it('preserva campos não-sensíveis inalterados', () => {
    const result = toUserResponse(base);
    expect(result.id).toBe('usr-001');
    expect(result.name).toBe('João Admin');
    expect(result.email).toBe('joao@test.com');
    expect(result.department).toBe('TI');
  });

  it('role desconhecido passa através sem alteração', () => {
    const result = toUserResponse({ ...base, role: 'SUPER_ADMIN' });
    expect(result.role).toBe('SUPER_ADMIN');
  });
});
