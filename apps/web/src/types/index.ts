export type UserRole = 'admin' | 'gestor' | 'operador';

export interface User {
    id: string;
    name: string;
    email: string;
    password: string;
    role: UserRole;
    department?: string;
    ddi?: string;
    phone?: string;
    createdAt: string;
}

export type DebtorStatus = 'ativo' | 'em_negociacao' | 'acordado' | 'quitado' | 'inativo';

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

export type InstallmentStatus = 'pendente' | 'pago' | 'atrasado' | 'cancelado';

export interface Debtor {
    id: string;
    name: string;
    email: string;
    phone: string;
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
    createdBy?: string;
    createdAt: string;
    updatedAt: string;
}

export interface NegotiationInstallment {
    id: string;
    numero: number;
    valor: number;
    valorBase: number;
    juros: number;
    multa: number;
    status: InstallmentStatus;
    dueDate?: string;
    paidAt?: string;
    paymentMethod?: string;
    receiptId?: string;
}

export interface Negotiation {
    id: string;
    debtorId: string;
    status: string;
    originalAmount: number;
    proposedAmount: number;
    discountAmount?: number;
    discountPercent?: number;
    installments: number;
    amountRecovered?: number;
    remainingBalance?: number;
    createdBy?: string;
    createdByName?: string;
    createdAt: string;
    updatedAt: string;
    negotiationInstallments?: NegotiationInstallment[];
}

export interface PaymentLink {
    id: string;
    negotiationId: string;
    installmentId?: string;
    debtorId: string;
    nome: string;
    valor: number;
    status: 'pendente' | 'pago' | 'expirado';
    link: string;
    paymentMethod?: string;
    expiresAt?: string;
    createdBy?: string;
    createdAt: string;
}

export interface Receipt {
    id: string;
    negotiationId: string;
    debtorId: string;
    fileName: string;
    fileType: string;
    fileSize: number;
    fileData: string;
    uploadedBy: string;
    uploadedAt: string;
    metadata?: {
        installmentId?: string;
        amount?: number;
        date?: string;
    };
}

export interface ActivityLog {
    id: string;
    userId: string;
    userName: string;
    action: string;
    module: string;
    entityId?: string;
    details?: string;
    createdAt: string;
}
export interface SalePaymentMethod {
    id: string;
    paymentMethodId: string;
    paymentMethodName: string;
    isInstant: boolean;
    minEntrance: number;
    totalValue: number;
    installments: number;
    installmentValue: number;
    firstInstallmentDate: string;
}

export interface Negotiation {
    id: string;
    debtorId: string;
    status: string;
    originalAmount: number;
    proposedAmount: number;
    discountAmount?: number;
    discountPercent?: number;
    installments: number;
    amountRecovered?: number;
    remainingBalance?: number;
    createdBy?: string;
    createdByName?: string;
    createdAt: string;
    updatedAt: string;
    negotiationInstallments?: NegotiationInstallment[];
    salePaymentMethods?: SalePaymentMethod[];
}
export interface PaymentMethod {
    id: string;
    name: string;
    enabled: boolean;
    maxInstallments: number;
    minInstallmentValue: number;
    type: 'manual' | 'automatico';
    method: string;
    isInstantPayment: boolean;
    exclusiveToCountry?: string;
    bankName?: string;
    bankAccount?: string;
    bankAgency?: string;
    pixKey?: string;
    createdBy?: string;
    createdAt: string;
    updatedAt: string;
}
export type PaymentMethodType = 'manual' | 'automatico';

export type PaymentMethodMethod =
    | 'transferencia_bancaria'
    | 'boleto'
    | 'cartao_credito'
    | 'pix'
    | 'outro';