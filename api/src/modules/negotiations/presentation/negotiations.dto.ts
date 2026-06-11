export class CreateNegotiationDto {
    debtorId: string;
    originalAmount: number;
    proposedAmount: number;
    discountAmount?: number;
    discountPercent?: number;
    installments: number;
    createdBy?: string;
    createdByName?: string;
    negotiationInstallments?: CreateNegotiationInstallmentDto[];
}

export class CreateNegotiationInstallmentDto {
    numero: number;
    valor: number;
    valorBase: number;
    juros?: number;
    multa?: number;
    dueDate?: string;
    paymentMethod?: string;
}

export class UpdateNegotiationDto {
    status?: string;
    amountRecovered?: number;
    remainingBalance?: number;
    negotiationInstallments?: UpdateNegotiationInstallmentDto[];
}

export class UpdateNegotiationInstallmentDto {
    id?: string;
    status?: string;
    paidAt?: string;
    paymentMethod?: string;
    receiptId?: string;
}