export type NegotiationStatus = 'rascunho' | 'em_negociacao' | 'acordado' | 'falhado' | 'concluido';

export interface NegotiationInstallment {
    id: string;
    numero: number;
    valor: number;
    valorBase: number;
    juros: number;
    multa: number;
    status: string;
    dueDate?: string;
    paidAt?: string;
    paymentMethod?: string;
    receiptId?: string;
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
    createdById?: string;
    createdBy?: { id: string; name: string } | string;
    createdByName?: string;
    createdAt: string;
    updatedAt: string;
    negotiationInstallments?: NegotiationInstallment[];
    salePaymentMethods?: SalePaymentMethod[];
}

export interface NegotiationFilters {
    debtorId?: string;
    status?: string;
    createdBy?: string;
    dataInicio?: string;
    dataFim?: string;
}

export interface PaymentSimulation {
    id: string;
    paymentMethodId: string;
    paymentMethodName: string;
    isInstant: boolean;
    minEntrance: number;
    totalValue: number;
    installments: number;
    installmentValue: number;
    firstInstallmentDate: string;
    maxInstallments: number;
    discountPercent: number;
    originalValue: number;
}
