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
    totalValue: number;
    installments: number;
    installmentValue: number;
    firstInstallmentDate: string;
}

// Cronograma de cobranças (boletos/parcelas) gerado pela negociação — cada
// Negociação possui várias dessas ("Cobranças" na hierarquia Aluno -> Negociação -> Cobranças).
export type PaymentPlanInstallmentStatus = 'PENDING' | 'PAID' | 'OVERDUE';

// null/ausente = desconto dentro do limite, nunca precisou de aprovação.
// PENDING bloqueia geração de link/cobrança no backend até um
// MANAGER/DEV/ADMIN revisar (ver PUT /negotiations/:id/discount-approval).
export type DiscountApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export type RenegotiationTermStatus = 'PENDING' | 'OK';

export interface PaymentPlanInstallment {
    id: string;
    negotiationId: string;
    sequenceNumber: number;
    dueDate: string;
    amount: number;
    status: PaymentPlanInstallmentStatus;
    paidAmount?: number | null;
    paidAt?: string | null;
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
    // Independente de status — arquivar só tira da listagem padrão.
    archivedAt?: string | null;
    discountApprovalStatus?: DiscountApprovalStatus | null;
    discountApprovedById?: string | null;
    discountApprovedAt?: string | null;
    // Termo de renegociação (assinado fora do sistema). OK + entrada paga libera
    // os boletos futuros. O arquivo abre por negotiationsService.getTermFile.
    termStatus?: RenegotiationTermStatus;
    termConfirmedAt?: string | null;
    termFileName?: string | null;
    hasTermFile?: boolean;
    // Só presente em GET /negotiations/:id (o backend inclui o customer completo aninhado nesse endpoint específico).
    customer?: Customer;
    // Simulação de proposta feita na criação (client-side, nunca persistida parcela-a-parcela).
    salePaymentMethods?: SalePaymentMethod[];
    // Cobranças (boletos/parcelas) geradas por essa negociação.
    paymentPlan?: PaymentPlanInstallment[];
    // Forma(s) de pagamento do(s) título(s) originais cobertos por essa negociação
    // (derivado no backend a partir de FinancialTitle.paymentMethod — ver toNegotiationResponse).
    paymentMethods?: string[];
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
    totalValue: number;
    installments: number;
    installmentValue: number;
    firstInstallmentDate: string;
    maxInstallments: number;
    discountPercent: number;
    originalValue: number;
}
