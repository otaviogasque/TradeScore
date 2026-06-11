export class NegotiationEntity {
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
    createdAt: Date;
    updatedAt: Date;
}