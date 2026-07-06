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
    if (!data.name) errors.push('Nome é obrigatório');
    if (!data.email) errors.push('Email é obrigatório');
    if (!data.phone) errors.push('Telefone é obrigatório');
    if (!data.cpfCnpj) errors.push('CPF/CNPJ é obrigatório');
    if (!data.totalDebt || data.totalDebt <= 0) errors.push('Valor da dívida deve ser maior que zero');
    if (!data.debtDate) errors.push('Data da dívida é obrigatória');
    return errors;
};

export type DebtorFormErrors = Partial<Record<
    'name' | 'email' | 'phone' | 'cpfCnpj' | 'totalDebt' | 'debtDate' |
    'address' | 'city' | 'state' | 'zipCode' |
    'originalPurchaseAmount' | 'purchaseDate' | 'originalInstallments' |
    'installmentAmount' | 'defaultStartDate' | 'paidInstallments',
    string
>>;

export function validateDebtorForm(data: Record<string, string>): DebtorFormErrors {
    const errors: DebtorFormErrors = {};

    if (!data.name?.trim()) errors.name = 'Nome é obrigatório';

    if (!data.email?.trim()) errors.email = 'E-mail é obrigatório';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) errors.email = 'E-mail inválido';

    if (!data.phone?.trim()) errors.phone = 'Telefone é obrigatório';

    if (!data.cpfCnpj?.trim()) {
        errors.cpfCnpj = 'CPF/CNPJ é obrigatório';
    } else {
        const digits = data.cpfCnpj.replace(/\D/g, '');
        if (digits.length !== 11 && digits.length !== 14)
            errors.cpfCnpj = 'CPF deve ter 11 dígitos ou CNPJ deve ter 14 dígitos';
    }

    if (!data.address?.trim()) errors.address = 'Endereço é obrigatório';
    if (!data.city?.trim()) errors.city = 'Cidade é obrigatória';
    if (!data.state?.trim()) errors.state = 'Estado é obrigatório';
    if (!data.zipCode?.trim()) errors.zipCode = 'CEP é obrigatório';

    if (!data.originalPurchaseAmount || parseFloat(data.originalPurchaseAmount) <= 0)
        errors.originalPurchaseAmount = 'Valor original da compra é obrigatório';

    if (!data.purchaseDate) errors.purchaseDate = 'Data da compra é obrigatória';

    if (!data.originalInstallments || parseInt(data.originalInstallments) < 1)
        errors.originalInstallments = 'Número de parcelas é obrigatório';

    if (!data.installmentAmount || parseFloat(data.installmentAmount) <= 0)
        errors.installmentAmount = 'Valor da parcela é obrigatório';

    if (!data.defaultStartDate) errors.defaultStartDate = 'Data de início das parcelas é obrigatória';

    if (data.paidInstallments && data.originalInstallments) {
        const paid = parseInt(data.paidInstallments);
        const original = parseInt(data.originalInstallments);
        if (!isNaN(paid) && !isNaN(original) && paid > original)
            errors.paidInstallments = `Parcelas pagas não podem ser maiores que as originais (${original})`;
    }

    return errors;
}
