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

export type LoginFormErrors = Partial<Record<'email' | 'password', string>>;

export function validateLoginForm(data: { email: string; password: string }): LoginFormErrors {
    const errors: LoginFormErrors = {};
    if (!data.email) {
        errors.email = 'Email é obrigatório';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
        errors.email = 'Email inválido';
    }
    if (!data.password) {
        errors.password = 'Senha é obrigatória';
    } else if (data.password.length < 6) {
        errors.password = 'Senha deve ter no mínimo 6 caracteres';
    }
    return errors;
}