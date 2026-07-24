import { UserRole } from '@prisma/client';

export const CEO_EMAIL = 'pipo@tradestars.com.br';

export function resolveRole(email: string, sector: string | null, sourceRole: string): UserRole {
  if (email === CEO_EMAIL) return UserRole.ADMIN;
  if (sector?.toUpperCase() === 'TEI') return UserRole.DEV;
  const normalized = sourceRole?.trim() ?? '';
  // Líder e Co-líder de setor viram gestor (MANAGER) no TradeScore — ambos têm
  // papel de liderança. OBS: distinguir "quem recebe pedido de aprovação" (só o
  // Líder) exigiria guardar o sub-papel de origem — o papel MANAGER sozinho não
  // separa Líder de Co-líder.
  if (normalized === 'Líder' || normalized === 'Co-líder') return UserRole.MANAGER;
  return UserRole.OPERATOR;
}

export function resolveStatus(email: string): 'ACTIVE' | 'INACTIVE' {
  return email.endsWith('.desativado') ? 'INACTIVE' : 'ACTIVE';
}

/**
 * Líder do setor = apenas a role de origem "Líder" (exata). "Co-líder" continua
 * gestor (ver resolveRole), mas NÃO é o líder para fins de roteamento de
 * aprovações. Case-sensitive, como resolveRole.
 */
export function resolveIsSectorLead(sourceRole: string): boolean {
  return (sourceRole?.trim() ?? '') === 'Líder';
}
