export interface DebtorSchema {
    name: string;
    email: string;
    phone: string;
    cpfCnpj: string;
    totalDebt: number;
    debtDate: string;
    status: string;
}

export const validateDebtorSchema = (data: DebtorSchema): string[] => {
    const errors: string[] = [];
    if (!data.name) errors.push('Nome Ã© obrigatÃ³rio');
    if (!data.email) errors.push('Email Ã© obrigatÃ³rio');
    if (!data.phone) errors.push('Telefone Ã© obrigatÃ³rio');
    if (!data.cpfCnpj) errors.push('CPF/CNPJ Ã© obrigatÃ³rio');
    if (!data.totalDebt || data.totalDebt <= 0) errors.push('Valor da dÃ­vida deve ser maior que zero');
    if (!data.debtDate) errors.push('Data da dÃ­vida Ã© obrigatÃ³ria');
    return errors;
};

export type DebtorFormErrors = Partial<Record<
    'name' | 'email' | 'phone' | 'cpfCnpj' | 'totalDebt' | 'debtDate' |
    'address' | 'city' | 'state' | 'zipCode' |
    'originalPurchaseAmount' | 'purchaseDate' | 'originalInstallments' |
    'installmentAmount' | 'defaultStartDate',
    string
>>;

export function validateDebtorForm(data: Record<string, string>): DebtorFormErrors {
    const errors: DebtorFormErrors = {};

    if (!data.name?.trim()) errors.name = 'Nome Ã© obrigatÃ³rio';

    if (!data.email?.trim()) errors.email = 'E-mail Ã© obrigatÃ³rio';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) errors.email = 'E-mail invÃ¡lido';

    if (!data.phone?.trim()) errors.phone = 'Telefone Ã© obrigatÃ³rio';

    if (!data.cpfCnpj?.trim()) errors.cpfCnpj = 'CPF Ã© obrigatÃ³rio';

    if (!data.address?.trim()) errors.address = 'EndereÃ§o Ã© obrigatÃ³rio';
    if (!data.city?.trim()) errors.city = 'Cidade Ã© obrigatÃ³ria';
    if (!data.state?.trim()) errors.state = 'Estado Ã© obrigatÃ³rio';
    if (!data.zipCode?.trim()) errors.zipCode = 'CEP Ã© obrigatÃ³rio';

    if (!data.originalPurchaseAmount || parseFloat(data.originalPurchaseAmount) <= 0)
        errors.originalPurchaseAmount = 'Valor original da compra Ã© obrigatÃ³rio';

    if (!data.purchaseDate) errors.purchaseDate = 'Data da compra Ã© obrigatÃ³ria';

    if (!data.originalInstallments || parseInt(data.originalInstallments) < 1)
        errors.originalInstallments = 'NÃºmero de parcelas Ã© obrigatÃ³rio';

    if (!data.installmentAmount || parseFloat(data.installmentAmount) <= 0)
        errors.installmentAmount = 'Valor da parcela Ã© obrigatÃ³rio';

    if (!data.defaultStartDate) errors.defaultStartDate = 'Data de inÃ­cio das parcelas Ã© obrigatÃ³ria';

    return errors;
}
