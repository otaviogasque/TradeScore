export type ReceiptStatus = 'pendente' | 'validado' | 'rejeitado';

// Shape real do backend (toReceiptResponse) — não há debtorId (o Receipt só
// se relaciona a uma Negotiation; o cliente dono, quando necessário, é
// resolvido via negotiation.customerId). Também não há fileSize/fileData/
// metadata persistidos: o backend salva fileUrl (data-URI base64) e fileName
// recebidos no POST, e infere mimeType a partir dos magic bytes do conteúdo.
export interface Receipt {
    id: string;
    // Comprovante é de uma negociação OU de uma parcela original (installmentId).
    negotiationId: string | null;
    installmentId?: string | null;
    installment?: {
        id: string;
        sequenceNumber: number;
        dueDate: string;
        amount: number;
        status: string;
        financialTitle?: { customer?: { id: string; name: string } };
    } | null;
    uploadedById: string | null;
    fileUrl: string;
    fileName: string;
    mimeType: string | null;
    /** Observação de quem enviou (opcional). */
    notes?: string | null;
    status: ReceiptStatus;
    uploadedAt: string;
    updatedAt: string;
    deletedAt: string | null;
}

export interface CreateReceiptInput {
    negotiationId: string;
    fileUrl: string;
    fileName: string;
}

export interface UpdateReceiptStatusInput {
    status: ReceiptStatus;
}
