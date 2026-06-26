export type DebtorStatus = 'ativo' | 'em_negociacao' | 'acordado' | 'quitado' | 'inativo';

export type InstallmentStatus = 'pendente' | 'pago' | 'atrasado' | 'cancelado';

export interface Installment {
    id: string;
    numero: number;
    total: number;
    valor: number;
    valorBase: number;
    juros: number;
    multa: number;
    status: InstallmentStatus;
    dueDate?: string;
}

export interface Debtor {
    id: string;
    name: string;
    email: string;
    phone: string;
    ddi?: string;
    cpfCnpj: string;
    address: string;
    city: string;
    state: string;
    zipCode: string;
    country?: string;
    profession?: string;
    product?: string;
    tag?: string;
    seller?: string;
    notes?: string;
    status: DebtorStatus;
    debtAmount: number;
    debtDate: string;
    installments?: Installment[];
    originalPurchaseAmount?: number;
    purchaseDate?: string;
    paymentMethod?: string;
    originalInstallments?: number;
    installmentAmount?: number;
    defaultStartDate?: string;
    paidInstallments?: number;
    accruedInterest?: number;
    penalties?: number;
    createdBy?: { id: string; name: string } | null;
    createdAt: string;
    updatedAt: string;
}

export interface DebtorFilters {
    status?: string[];
    produtos?: string[];
    paises?: string[];
    etiquetas?: string[];
    valorMin?: string;
    valorMax?: string;
    dataInicio?: string;
    dataFim?: string;
    periodoInadimplencia?: string;
    search?: string;
}

export interface DebtorStats {
    total: number;
    totalDebt: number;
    averageDaysOverdue: number;
}
