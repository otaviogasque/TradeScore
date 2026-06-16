import { CreateReceiptInput } from '../types';

export function validateCreateReceipt(data: CreateReceiptInput): string[] {
    const errors: string[] = [];
    if (!data.negotiationId) errors.push('ID da negociação é obrigatório');
    if (!data.fileUrl) errors.push('URL do arquivo é obrigatória');
    if (!data.fileName) errors.push('Nome do arquivo é obrigatório');
    return errors;
}
