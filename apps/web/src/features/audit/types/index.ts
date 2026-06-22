export type AuditAction =
    | 'Criação'
    | 'Atualização'
    | 'Exclusão'
    | 'Exportação'
    | 'Login'
    | 'Logout';

export type AuditModule =
    | 'devedores'
    | 'negociações'
    | 'usuários'
    | 'pagamentos'
    | 'comissões'
    | 'configurações'
    | 'relatórios'
    | 'comprovantes'
    | 'notificações'
    | 'auth';

export interface AuditLog {
    id: string;
    userId: string;
    userName: string;
    action: AuditAction;
    module: AuditModule;
    entityId?: string;
    details?: string;
    createdAt: string;
}

export interface AuditFilters {
    search?: string;
    module?: AuditModule | '';
    action?: AuditAction | '';
}

/** Generic activity log used by the frontend storage layer */
export interface ActivityLog {
    id: string;
    userId: string;
    userName: string;
    action: string;
    module: string;
    entityId?: string;
    details?: string;
    createdAt: string;
}
