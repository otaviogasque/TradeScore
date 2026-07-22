import { getEffectivePermissions } from './user-permissions';

export type FrontendRole = 'admin' | 'gestor' | 'operador' | 'dev';

export const ROLE_TO_PRISMA: Record<FrontendRole, string> = {
  admin: 'ADMIN',
  gestor: 'MANAGER',
  operador: 'OPERATOR',
  dev: 'DEV',
};

export const ROLE_FROM_PRISMA: Record<string, FrontendRole> = {
  ADMIN: 'admin',
  MANAGER: 'gestor',
  OPERATOR: 'operador',
  DEV: 'dev',
};

export function toUserResponse(user: any) {
  const { passwordHash, refreshTokenHash, ...rest } = user;
  return {
    ...rest,
    role: ROLE_FROM_PRISMA[rest.role] ?? rest.role,
    // Sempre as 6 chaves resolvidas (override + padrão do papel) — o frontend
    // nunca recalcula isso, só reflete o que o backend decidiu de verdade.
    effectivePermissions: getEffectivePermissions(user),
  };
}

