export type NegotiationStatus = 'rascunho' | 'em_negociacao' | 'acordado' | 'falhado' | 'concluido';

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