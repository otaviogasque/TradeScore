import { Customer } from '@/features/customers/types/customer.types';

// Enum real do backend (traduzido de NEGOTIATION_STATUS_FROM_PRISMA:
// PENDING/IN_PROGRESS/AGREED/CANCELLED/COMPLETED). Não existem 'rascunho' nem
// 'falhado' — um conjunto antigo divergente usava esses valores, descartado.
export type NegotiationStatus = 'pendente' | 'em_andamento' | 'acordado' | 'cancelado' | 'concluido';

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
    customerId: string;
    status: NegotiationStatus;
    originalAmount: number | null;
    proposedAmount: number | null;
    discountAmount?: number | null;
    discountPercent?: number | null;
    plannedInstallments: number;
    amountRecovered?: number | null;
    remainingBalance?: number | null;
    notes?: string | null;
    createdById?: string;
    createdByName?: string | null;
    createdAt: string;
    updatedAt: string;
    // Só presente em GET /negotiations/:id (o backend inclui o customer completo aninhado nesse endpoint específico).
    customer?: Customer;
    // Simulação de proposta feita na criação (client-side, nunca persistida parcela-a-parcela).
    salePaymentMethods?: SalePaymentMethod[];
}

export interface NegotiationFilters {
    customerId?: string;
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
