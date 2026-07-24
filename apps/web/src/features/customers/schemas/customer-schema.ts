export type CustomerFormErrors = Partial<Record<
    'name' | 'email' | 'phone' | 'cpfCnpj' | 'address' | 'city' | 'state' | 'zipCode',
    string
>>;

export function validateCustomerForm(data: Record<string, string>): CustomerFormErrors {
    const errors: CustomerFormErrors = {};

    if (!data.name?.trim()) errors.name = 'Nome é obrigatório';

    if (!data.email?.trim()) errors.email = 'E-mail é obrigatório';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) errors.email = 'E-mail inválido';

    if (data.cpfCnpj?.trim()) {
        const digits = data.cpfCnpj.replace(/\D/g, '');
        if (digits.length !== 11 && digits.length !== 14)
            errors.cpfCnpj = 'CPF deve ter 11 dígitos ou CNPJ deve ter 14 dígitos';
    }

    return errors;
}
