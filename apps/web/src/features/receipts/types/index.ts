export type ReceiptStatus = 'pendente' | 'validado' | 'rejeitado';

export interface Receipt {
    id: string;
    negotiationId: string;
    fileUrl: string;
    fileName: string;
    status: ReceiptStatus;
    uploadedAt: string;
    uploadedBy?: string;
}

export interface CreateReceiptInput {
    negotiationId: string;
    fileUrl: string;
    fileName: string;
}

export interface UpdateReceiptStatusInput {
    status: ReceiptStatus;
}
