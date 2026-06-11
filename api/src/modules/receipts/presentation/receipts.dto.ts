export class CreateReceiptDto {
    negotiationId: string;
    debtorId: string;
    fileName: string;
    fileType: string;
    fileSize: number;
    fileData: string;
    uploadedBy: string;
    installmentId?: string;
    amount?: number;
    date?: string;
}