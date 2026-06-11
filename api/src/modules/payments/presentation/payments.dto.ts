export class CreatePaymentLinkDto {
    negotiationId: string;
    installmentId?: string;
    debtorId: string;
    nome: string;
    valor: number;
    link: string;
    paymentMethod?: string;
    expiresAt?: string;
    createdBy?: string;
}

export class UpdatePaymentLinkDto {
    status?: string;
    expiresAt?: string;
}