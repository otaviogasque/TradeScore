export type UserFormErrors = Partial<Record<
    'name' | 'email' | 'role' | 'department',
    string
>>;

export function validateUserForm(data: Record<string, string>): UserFormErrors {
    const errors: UserFormErrors = {};

    if (!data.name?.trim()) errors.name = 'Nome é obrigatório';

    if (!data.email?.trim()) errors.email = 'E-mail é obrigatório';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) errors.email = 'E-mail inválido';

    if (!data.role || !['admin', 'gestor', 'operador', 'dev'].includes(data.role))
        errors.role = 'Função é obrigatória';

    if (!data.department?.trim()) errors.department = 'Time é obrigatório';

    return errors;
}
