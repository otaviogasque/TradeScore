export type UserRole = 'admin' | 'gestor' | 'operador' | 'dev';

export interface User {
    id: string;
    name: string;
    email: string;
    password: string;
    role: UserRole;
    status?: string;
    department?: string;
    ddi?: string;
    phone?: string;
    createdAt: string;
    updatedAt?: string;
}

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
