import { UserRole } from '@prisma/client';

export const CEO_EMAIL = 'pipo@tradestars.com.br';

export function resolveRole(email: string, sector: string | null, sourceRole: string): UserRole {
  if (email === CEO_EMAIL) return UserRole.ADMIN;
  if (sector?.toUpperCase() === 'TEI') return UserRole.DEV;
  const normalized = sourceRole?.trim() ?? '';
  if (normalized === 'Líder') return UserRole.MANAGER;
  return UserRole.OPERATOR;
}

export function resolveStatus(email: string): 'ACTIVE' | 'INACTIVE' {
  return email.endsWith('.desativado') ? 'INACTIVE' : 'ACTIVE';
}
