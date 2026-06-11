export class ReceiptEntity {
    id: string;
    negotiationId: string;
    debtorId: string;
    fileName: string;
    fileType: string;
    fileSize: number;
    fileData: string;
    uploadedBy: string;
    uploadedAt: Date;
    installmentId?: string;
    amount?: number;
    date?: string;
}