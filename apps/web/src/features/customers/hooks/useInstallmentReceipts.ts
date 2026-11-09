'use client';

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { receiptsService } from '@/features/receipts/services/receipts.service';
import { auditService } from '@/features/audit/services/audit.service';

export interface InstallmentReceipt {
    id: string;
    installmentId: string;
    fileUrl: string;
    fileName: string;
    status: 'pendente' | 'validado' | 'rejeitado' | string;
    uploadedAt: string;
    notes?: string | null;
}

/**
 * Comprovantes de PARCELA do aluno (parcela original já paga por fora). Validar
 * um deles dá baixa na parcela no backend (UpdateReceiptStatusUseCase), então
 * quem chama recarrega as parcelas em `onInstallmentPaid`.
 */
export function useInstallmentReceipts(customerId: string, customerName: string, onInstallmentPaid: () => void) {
    const [receipts, setReceipts] = useState<InstallmentReceipt[]>([]);

    const load = useCallback(() => {
        receiptsService
            .list({ customerId, limit: '100' })
            .then((data: InstallmentReceipt[]) => setReceipts(data))
            .catch(() => {});
    }, [customerId]);

    useEffect(() => { load(); }, [load]);

    // Mais recente por parcela: é o que a linha mostra (a lista vem do mais novo
    // para o mais antigo).
    const latestByInstallment = receipts.reduce<Record<string, InstallmentReceipt>>((acc, r) => {
        if (r.installmentId && !acc[r.installmentId]) acc[r.installmentId] = r;
        return acc;
    }, {});

    const upload = async (installmentId: string, label: string, file: File, fileData: string, notes?: string) => {
        try {
            await receiptsService.create({ installmentId, fileUrl: fileData, fileName: file.name, notes });
        } catch (err) {
            toast.error(err instanceof Error && err.message ? err.message : 'Erro ao enviar comprovante. Tente novamente.');
            return;
        }
        toast.success('Comprovante enviado. A parcela será dada como paga quando um gestor validar.');
        auditService.create({
            action: 'Upload de Comprovante de Parcela',
            module: 'comprovantes',
            entityId: installmentId,
            details: `Comprovante da ${label} de ${customerName} enviado para validação`,
        });
        load();
    };

    const review = async (receipt: InstallmentReceipt, decision: 'validado' | 'rejeitado') => {
        try {
            await receiptsService.updateStatus(receipt.id, decision);
        } catch (err) {
            toast.error(err instanceof Error && err.message ? err.message : 'Erro ao revisar comprovante.');
            return;
        }
        toast.success(decision === 'validado' ? 'Comprovante validado — parcela dada como paga.' : 'Comprovante rejeitado.');
        load();
        if (decision === 'validado') onInstallmentPaid();
    };

    return { latestByInstallment, upload, review };
}
