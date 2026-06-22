export type ReceiptStatus = 'pendente' | 'validado' | 'rejeitado';

export interface Receipt {
    id: string;
    negotiationId: string;
    debtorId: string;
    fileName: string;
    fileType: string;
    fileSize: number;
    fileData: string;
    fileUrl?: string;
    status?: ReceiptStatus;
    uploadedBy: string;
    uploadedAt: string;
    metadata?: {
        installmentId?: string;
        amount?: number;
        date?: string;
    };
}

export interface CreateReceiptInput {
    negotiationId: string;
    fileUrl?: string;
    fileData?: string;
    fileName: string;
    fileType?: string;
}

export interface UpdateReceiptStatusInput {
    status: ReceiptStatus;
}
