import { UserRole } from '@/features/users/types/user.types';

export interface Permission {
    module: string;
    canView: boolean;
    canCreate: boolean;
    canEdit: boolean;
    canDelete: boolean;
    canExport: boolean;
}

export type ModuleName =
    | 'dashboard'
    | 'customers'
    | 'negotiations'
    | 'payment_links'
    | 'payment_methods'
    | 'campaigns'
    | 'receipts'
    | 'settings'
    | 'users'
    | 'audit'
    | 'notifications';

export const PERMISSIONS: Record<UserRole, Record<ModuleName, Permission>> = {
    operador: {
        dashboard:       { module: 'dashboard',       canView: true,  canCreate: false, canEdit: false, canDelete: false, canExport: false },
        // canEdit=false nos dois: PUT /customers/:id e PUT /negotiations/:id
        // sempre foram @Roles('ADMIN','DEV','MANAGER') — operador nunca teve
        // isso de verdade, e o botao marcado so produzia 403 na cara do
        // usuario. Criar segue liberado (canCreate), que e o fluxo do papel.
        customers:       { module: 'customers',       canView: true,  canCreate: true,  canEdit: false, canDelete: false, canExport: false },
        negotiations:    { module: 'negotiations',    canView: true,  canCreate: true,  canEdit: false, canDelete: false, canExport: false },
        payment_links:   { module: 'payment_links',   canView: true,  canCreate: true,  canEdit: false, canDelete: false, canExport: false },
        payment_methods: { module: 'payment_methods', canView: false, canCreate: false, canEdit: false, canDelete: false, canExport: false },
        campaigns:       { module: 'campaigns',       canView: false, canCreate: false, canEdit: false, canDelete: false, canExport: false },
        // canView=false controla APENAS o item "Comprovantes" no menu lateral (é o
        // único consumidor de canViewModule('receipts')). A tela é a FILA DE
        // VALIDAÇÃO — as ações dela são Validar e Rejeitar, exclusivas de
        // gestor/admin —, e ela lista os comprovantes de todos os clientes, de toda
        // a base. Um operador escopado à própria carteira não pode ver isso.
        // Enviar comprovante ele continua podendo (canCreate), pelo caminho certo:
        // o modal da própria negociação.
        receipts:        { module: 'receipts',        canView: false, canCreate: true,  canEdit: false, canDelete: false, canExport: false },
        settings:        { module: 'settings',        canView: false, canCreate: false, canEdit: false, canDelete: false, canExport: false },
        users:           { module: 'users',           canView: false, canCreate: false, canEdit: false, canDelete: false, canExport: false },
        audit:           { module: 'audit',           canView: false, canCreate: false, canEdit: false, canDelete: false, canExport: false },
        notifications:   { module: 'notifications',   canView: false, canCreate: false, canEdit: false, canDelete: false, canExport: false },
    },
    gestor: {
        dashboard:       { module: 'dashboard',       canView: true, canCreate: false, canEdit: false, canDelete: false, canExport: true  },
        customers:       { module: 'customers',       canView: true, canCreate: true,  canEdit: true,  canDelete: true,  canExport: true  },
        // canDelete=false: DELETE /negotiations/:id exige a permissao
        // delete_negotiation, que e false para MANAGER em DEFAULT_PERMISSIONS
        // (o comentario de lá registra: "Gestor nunca teve isso de verdade,
        // mesmo a tela antiga mostrando marcado").
        negotiations:    { module: 'negotiations',    canView: true, canCreate: true,  canEdit: true,  canDelete: false, canExport: true  },
        payment_links:   { module: 'payment_links',   canView: true, canCreate: true,  canEdit: true,  canDelete: true,  canExport: true  },
        // canDelete liberado em 14/08/2026: DELETE /payment-methods/:id e
        // DELETE /campaigns/:id sempre aceitaram MANAGER no backend — só o botão
        // não aparecia. Quem cria e edita também apaga; sem isso o gestor
        // cadastrava uma campanha errada e precisava de um admin só pra apagá-la.
        payment_methods: { module: 'payment_methods', canView: true, canCreate: true,  canEdit: true,  canDelete: true,  canExport: false },
        campaigns:       { module: 'campaigns',       canView: true, canCreate: true,  canEdit: true,  canDelete: true,  canExport: false },
        // canDelete=false: a API de comprovantes tem GET, POST e
        // PATCH :id/status — nao existe DELETE /receipts/:id. Comprovante
        // rejeitado muda de status, nao e apagado (a trilha tem de ficar).
        receipts:        { module: 'receipts',        canView: true, canCreate: true,  canEdit: true,  canDelete: false, canExport: true  },
        settings:        { module: 'settings',        canView: true, canCreate: false, canEdit: true,  canDelete: false, canExport: false },
        // Gestor só visualiza usuários agora — trocar papel/permissões de
        // qualquer um passou a ser exclusivo de DEV/ADMIN.
        users:           { module: 'users',           canView: true, canCreate: false, canEdit: false, canDelete: false, canExport: false },
        audit:           { module: 'audit',           canView: false, canCreate: false, canEdit: false, canDelete: false, canExport: false },
        notifications:   { module: 'notifications',   canView: true, canCreate: false, canEdit: false, canDelete: false, canExport: false },
    },
    admin: {
        dashboard:       { module: 'dashboard',       canView: true, canCreate: true, canEdit: true, canDelete: true, canExport: true },
        customers:       { module: 'customers',       canView: true, canCreate: true, canEdit: true, canDelete: true, canExport: true },
        negotiations:    { module: 'negotiations',    canView: true, canCreate: true, canEdit: true, canDelete: true, canExport: true },
        payment_links:   { module: 'payment_links',   canView: true, canCreate: true, canEdit: true, canDelete: true, canExport: true },
        payment_methods: { module: 'payment_methods', canView: true, canCreate: true, canEdit: true, canDelete: true, canExport: true },
        campaigns:       { module: 'campaigns',       canView: true, canCreate: true, canEdit: true, canDelete: true, canExport: true },
        receipts:        { module: 'receipts',        canView: true, canCreate: true, canEdit: true, canDelete: true, canExport: true },
        settings:        { module: 'settings',        canView: true, canCreate: true, canEdit: true, canDelete: true, canExport: true },
        users:           { module: 'users',           canView: true, canCreate: true, canEdit: true, canDelete: true, canExport: true },
        audit:           { module: 'audit',           canView: true, canCreate: true, canEdit: true, canDelete: true, canExport: true },
        notifications:   { module: 'notifications',   canView: true, canCreate: true, canEdit: true, canDelete: true, canExport: true },
    },
    dev: {
        dashboard:       { module: 'dashboard',       canView: true, canCreate: true, canEdit: true, canDelete: true, canExport: true },
        customers:       { module: 'customers',       canView: true, canCreate: true, canEdit: true, canDelete: true, canExport: true },
        negotiations:    { module: 'negotiations',    canView: true, canCreate: true, canEdit: true, canDelete: true, canExport: true },
        payment_links:   { module: 'payment_links',   canView: true, canCreate: true, canEdit: true, canDelete: true, canExport: true },
        payment_methods: { module: 'payment_methods', canView: true, canCreate: true, canEdit: true, canDelete: true, canExport: true },
        campaigns:       { module: 'campaigns',       canView: true, canCreate: true, canEdit: true, canDelete: true, canExport: true },
        receipts:        { module: 'receipts',        canView: true, canCreate: true, canEdit: true, canDelete: true, canExport: true },
        settings:        { module: 'settings',        canView: true, canCreate: true, canEdit: true, canDelete: true, canExport: true },
        users:           { module: 'users',           canView: true, canCreate: true, canEdit: true, canDelete: true, canExport: true },
        audit:           { module: 'audit',           canView: true, canCreate: true, canEdit: true, canDelete: true, canExport: true },
        notifications:   { module: 'notifications',   canView: true, canCreate: true, canEdit: true, canDelete: true, canExport: true },
    },
};

export const hasPermission = (role: UserRole, module: ModuleName, action: keyof Omit<Permission, 'module'>): boolean => {
    return PERMISSIONS[role][module][action];
};

export const canViewModule = (role: UserRole, module: ModuleName): boolean => {
    return hasPermission(role, module, 'canView');
};

export const canCreateInModule = (role: UserRole, module: ModuleName): boolean => {
    return hasPermission(role, module, 'canCreate');
};

export const canEditInModule = (role: UserRole, module: ModuleName): boolean => {
    return hasPermission(role, module, 'canEdit');
};

export const canDeleteInModule = (role: UserRole, module: ModuleName): boolean => {
    return hasPermission(role, module, 'canDelete');
};

export const canExportFromModule = (role: UserRole, module: ModuleName): boolean => {
    return hasPermission(role, module, 'canExport');
};
