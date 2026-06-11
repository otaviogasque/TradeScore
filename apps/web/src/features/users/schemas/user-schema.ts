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