export class PaymentLinkEntity {
    id: string;
    negotiationId: string;
    installmentId?: string;
    debtorId: string;
    nome: string;
    valor: number;
    status: string;
    link: string;
    paymentMethod?: string;
    expiresAt?: string;
    createdBy?: string;
    createdAt: Date;
}