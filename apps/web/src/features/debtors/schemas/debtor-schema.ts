export interface DebtorSchema {
    name: string;
    email: string;
    phone: string;
    cpfCnpj: string;
    debtAmount: number;
    debtDate: string;
    status: string;
}

export const validateDebtorSchema = (data: DebtorSchema): string[] => {
    const errors: string[] = [];
    if (!data.name) errors.push('Nome é obrigatório');
    if (!data.email) errors.push('Email é obrigatório');
    if (!data.phone) errors.push('Telefone é obrigatório');
    if (!data.cpfCnpj) errors.push('CPF/CNPJ é obrigatório');
    if (!data.debtAmount || data.debtAmount <= 0) errors.push('Valor da dívida deve ser maior que zero');
    if (!data.debtDate) errors.push('Data da dívida é obrigatória');
    return errors;
};