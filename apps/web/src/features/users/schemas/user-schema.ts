export interface UserSchema {
    name: string;
    email: string;
    password: string;
    role: string;
}

export const validateUserSchema = (data: UserSchema): string[] => {
    const errors: string[] = [];
    if (!data.name) errors.push('Nome é obrigatório');
    if (!data.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) errors.push('Email inválido');
    if (!data.password || data.password.length < 6) errors.push('Senha deve ter no mínimo 6 caracteres');
    if (!['admin', 'gestor', 'operador'].includes(data.role)) errors.push('Role inválida');
    return errors;
};

export type UserFormErrors = Partial<Record<
    'name' | 'email' | 'password' | 'role' | 'department',
    string
>>;

export function validateUserForm(data: Record<string, string>, isEditing: boolean): UserFormErrors {
    const errors: UserFormErrors = {};

    if (!data.name?.trim()) errors.name = 'Nome é obrigatório';

    if (!data.email?.trim()) errors.email = 'E-mail é obrigatório';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) errors.email = 'E-mail inválido';

    if (!isEditing) {
        if (!data.password) errors.password = 'Senha é obrigatória';
        else if (data.password.length < 6) errors.password = 'Senha deve ter no mínimo 6 caracteres';
    } else if (data.password && data.password.length < 6) {
        errors.password = 'Nova senha deve ter no mínimo 6 caracteres';
    }

    if (!data.role || !['admin', 'gestor', 'operador', 'dev'].includes(data.role))
        errors.role = 'Função é obrigatória';

    if (!data.department?.trim()) errors.department = 'Time é obrigatório';

    return errors;
}
