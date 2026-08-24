export type UserRole = 'admin' | 'gestor' | 'operador' | 'dev';

export type PermissionKey =
    | 'create_negotiation'
    | 'generate_links'
    | 'mark_adimplente'
    | 'delete_negotiation'
    | 'manage_users'
    | 'view_reports';

export interface User {
    id: string;
    name: string;
    email: string;
    role: UserRole;
    status?: string;
    department?: string;
    ddi?: string;
    phone?: string;
    createdAt: string;
    updatedAt?: string;
    // Resolvidas pelo backend (padrão do papel + exceções individuais) — nunca
    // recalculadas no frontend, só refletidas. Só DEV pode editar (customPermissions
    // é a exceção bruta; effectivePermissions já vem com o padrão do papel aplicado).
    customPermissions?: Partial<Record<PermissionKey, boolean>>;
    effectivePermissions?: Record<PermissionKey, boolean>;
    // null/ausente = usa o percentual padrão de comissão do sistema. Só
    // DEV/ADMIN podem editar (ver checagem em UpdateUserUseCase no backend).
    commissionRate?: number | null;
}

export interface UserFilters {
    role?: string;
    department?: string;
    search?: string;
}

