export type PermissionKey =
  | 'create_negotiation'
  | 'generate_links'
  | 'mark_adimplente'
  | 'delete_negotiation'
  | 'view_users'
  | 'view_reports';

export const PERMISSION_KEYS: PermissionKey[] = [
  'create_negotiation',
  'generate_links',
  'mark_adimplente',
  'delete_negotiation',
  'view_users',
  'view_reports',
];

// Espelha o @Roles(...) que cada rota já tinha antes desta feature existir —
// nunca alterar isso pra "abrir" ou "fechar" acesso de um papel inteiro; isso
// muda o comportamento de todo mundo daquele papel de uma vez. Pra exceção
// individual, usar customPermissions no usuário (ver hasUserPermission abaixo).
//
// `view_users` aqui só controla se a pessoa VÊ a lista/detalhe de usuários
// (GET) — criar, editar, excluir e trocar permissão de qualquer usuário é
// exclusivo de DEV/ADMIN por regra de negócio (ver UpdateUserUseCase e
// UsersController), nunca controlável por essa chave ou por customPermissions.
export const DEFAULT_PERMISSIONS: Record<string, Record<PermissionKey, boolean>> = {
  ADMIN: {
    create_negotiation: true,
    generate_links: true,
    mark_adimplente: true,
    delete_negotiation: true,
    view_users: true,
    view_reports: true,
  },
  DEV: {
    create_negotiation: true,
    generate_links: true,
    mark_adimplente: true,
    delete_negotiation: true,
    view_users: true,
    view_reports: true,
  },
  MANAGER: {
    create_negotiation: true,
    generate_links: true,
    mark_adimplente: true,
    // DELETE /negotiations/:id sempre foi @Roles('ADMIN','DEV') só — Gestor
    // nunca teve isso de verdade, mesmo a tela antiga mostrando marcado.
    delete_negotiation: false,
    view_users: true,
    view_reports: true,
  },
  OPERATOR: {
    create_negotiation: true,
    // Emissao de cobranca (POST /billing/charges e variantes pix/boleto/card,
    // mais o link de checkout) passou a exigir esta permissao em vez de
    // @Roles('ADMIN','DEV'). Ligada para OPERATOR por decisao de 14/08/2026:
    // quem cria a negociacao tambem emite a cobranca dela. Cancelar, estornar e
    // e reprocessar tentativa seguem restritos a ADMIN/DEV.
    generate_links: true,
    mark_adimplente: false,
    delete_negotiation: false,
    view_users: false,
    // GET /reports/* sempre foi @Roles('ADMIN','DEV','MANAGER') só — Operador
    // nunca teve isso de verdade, mesmo a tela antiga mostrando marcado.
    view_reports: false,
  },
};

interface PermissionSubject {
  role: string;
  customPermissions?: unknown;
}

// Chave presente em customPermissions (mesmo que false) sempre vence o padrão
// do papel — é assim que uma exceção individual tanto restringe quanto libera
// além do que o papel normalmente permite.
// `view_users` se chamava `manage_users` até 22/09/2026 — o nome prometia mais
// do que a chave faz (só libera o GET). A migração
// 20260922120000_rename_manage_users_permission reescreve os customPermissions
// gravados, e esta linha cobre a janela entre o deploy do código e a migração,
// além de qualquer registro que tenha escapado. Pode sair depois que a migração
// estiver aplicada em todos os ambientes.
const CHAVE_ANTIGA: Partial<Record<PermissionKey, string>> = { view_users: 'manage_users' };

export function hasUserPermission(user: PermissionSubject, key: PermissionKey): boolean {
  const custom = user.customPermissions as Record<string, unknown> | null | undefined;
  if (custom && typeof custom[key] === 'boolean') return custom[key] as boolean;

  const antiga = CHAVE_ANTIGA[key];
  if (antiga && custom && typeof custom[antiga] === 'boolean') return custom[antiga] as boolean;

  return DEFAULT_PERMISSIONS[user.role]?.[key] ?? false;
}

export function getEffectivePermissions(user: PermissionSubject): Record<PermissionKey, boolean> {
  return Object.fromEntries(
    PERMISSION_KEYS.map((key) => [key, hasUserPermission(user, key)]),
  ) as Record<PermissionKey, boolean>;
}
