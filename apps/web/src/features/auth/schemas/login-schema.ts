export interface LoginSchema {
    email: string;
    password: string;
}

export const validateLoginSchema = (data: LoginSchema): string[] => {
    const errors: string[] = [];
    if (!data.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
        errors.push('Email inválido');
    }
    if (!data.password || data.password.length < 6) {
        errors.push('Senha deve ter no mínimo 6 caracteres');
    }
    return errors;
};