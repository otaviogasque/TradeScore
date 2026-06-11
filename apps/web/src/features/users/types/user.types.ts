export type UserRole = 'admin' | 'gestor' | 'operador';

export interface UserFilters {
    role?: string;
    department?: string;
    search?: string;
}

export interface UserFormData {
    name: string;
    email: string;
    password: string;
    role: UserRole;
    department?: string;
    ddi?: string;
    phone?: string;
}