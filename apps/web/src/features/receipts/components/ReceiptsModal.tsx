'use client';

import { useState, useEffect, useRef } from 'react';
import { User } from '@/types';
import { receiptsService } from '@/features/receipts/services/receipts.service';
import { formatDate } from '@/lib/utils/formatters';
import { X, FileText, Upload, CheckCircle, XCircle, Clock } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge, BadgeVariant } from '@/components/ui/Badge';
import { toast } from 'sonner';
import { prepareReceiptFile, RECEIPT_ACCEPT, RECEIPT_SHRUNK_MESSAGE } from '../utils/receipt-file';
import { ReceiptNote } from './ReceiptNote';
import { openReceiptFile } from '../utils/open-receipt-file';
import { FloatingLabelTextarea } from '@/components/ui/FloatingLabelInput';
import { OBSERVACAO_MAX } from '@/lib/utils/observacao';

interface ReceiptsModalProps {
    negotiationId: string;
    debtorName: string;
    currentUser: User;
    onClose: () => void;
}

const STATUS_INFO: Record<string, { label: string; variant: BadgeVariant; icon: any }> = {
    pendente:  { label: 'Pendente',  variant: 'warning', icon: Clock },
    validado:  { label: 'Validado',  variant: 'success', icon: CheckCircle },
    rejeitado: { label: 'Rejeitado', variant: 'danger',  icon: XCircle },
};

export function ReceiptsModal({ negotiationId, debtorName, currentUser, onClose }: ReceiptsModalProps) {
    const [receipts, setReceipts] = useState<any[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [uploading, setUploading] = useState(false);
    const [updatingId, setUpdatingId] = useState<string | null>(null);
    // Arquivo escolhido, aguardando a observação opcional e o "Enviar". Antes o
    // envio acontecia no instante em que o arquivo era escolhido.
    const [pendingFile, setPendingFile] = useState<File | null>(null);
    const [observacao, setObservacao] = useState('');
    const fileInputRef = useRef<HTMLInputElement>(null);

    // Mesma regra de PATCH /receipts/:id/status (@Roles ADMIN/DEV/MANAGER) — o DEV ficava sem os botões.
    const canManage = ['admin', 'gestor', 'dev'].includes(currentUser.role);

    const fetchReceipts = async () => {
        setIsLoading(true);
        try {
            const data = await receiptsService.list({ negotiationId });
            setReceipts(data);
        } catch {
            setReceipts([]);
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => { fetchReceipts(); }, [negotiationId]);

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const original = e.target.files?.[0];
        if (fileInputRef.current) fileInputRef.current.value = '';
        if (!original) return;

        // Imagem acima de 3 MB (print em PNG, foto) é reduzida em vez de recusada.
        const preparado = await prepareReceiptFile(original);
        if ('error' in preparado) {
            toast.error(preparado.error);
            return;
        }
        if (preparado.shrunk) toast.info(RECEIPT_SHRUNK_MESSAGE);
        setPendingFile(preparado.file);
    };

    const cancelPending = () => {
        setPendingFile(null);
        setObservacao('');
    };

    const handleSend = async () => {
        if (!pendingFile) return;
        setUploading(true);
        try {
            const dataUrl = await new Promise<string>((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(reader.result as string);
                reader.onerror = reject;
                reader.readAsDataURL(pendingFile);
            });
            await receiptsService.create({ negotiationId, fileUrl: dataUrl, fileName: pendingFile.name, notes: observacao });
            toast.success('Comprovante enviado com sucesso');
            cancelPending();
            await fetchReceipts();
        } catch (err) {
            // A recusa do servidor diz o motivo (extensão, tamanho, conteúdo).
            // O arquivo e a observação ficam no painel para tentar de novo.
            toast.error(err instanceof Error && err.message ? err.message : 'Erro ao enviar comprovante');
        } finally {
            setUploading(false);
        }
    };

    const handleUpdateStatus = async (id: string, status: string) => {
        setUpdatingId(id);
        try {
            await receiptsService.updateStatus(id, status);
            await fetchReceipts();
        } catch {
            toast.error('Erro ao atualizar status');
        } finally {
            setUpdatingId(null);
        }
    };

    return (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
            <div className="bg-white rounded-sm shadow-xl w-full max-w-2xl max-h-[80vh] flex flex-col">
                {/* Header */}
                <div className="flex items-center justify-between p-5 border-b">
                    <div className="flex items-center gap-2">
                        <FileText className="w-5 h-5 text-brand" />
                        <div>
                            <h2 className="text-text-primary text-body-md-semi">Comprovantes</h2>
                            <p className="text-caption text-text-secondary">{debtorName}</p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept={RECEIPT_ACCEPT}
                            className="hidden"
                            onChange={handleFileChange}
                        />
                        <Button
                            variant="primary"
                            size="sm"
                            disabled={uploading || !!pendingFile}
                            onClick={() => fileInputRef.current?.click()}
                        >
                            <Upload className="w-4 h-4 mr-1" />
                            {uploading ? 'Enviando…' : 'Upload'}
                        </Button>
                        <button onClick={onClose} className="p-1 rounded-sm hover:bg-light-200 text-text-secondary">
                            <X className="w-5 h-5" />
                        </button>
                    </div>
                </div>

                {/* Body */}
                <div className="flex-1 overflow-y-auto p-5">
                    {pendingFile && (
                        <div className="border-2 border-light-400 rounded-sm p-4 mb-5">
                            <div className="flex items-center gap-2 mb-3">
                                <FileText className="w-4 h-4 text-text-secondary" />
                                <span className="text-text-primary truncate">{pendingFile.name}</span>
                                <span className="text-caption text-text-secondary shrink-0">{(pendingFile.size / 1024).toFixed(0)} KB</span>
                            </div>
                            <p className="text-caption text-text-secondary mb-3">
                                Observação (opcional): casos específicos como abatimento ou pagamento parcial. Quem validar o comprovante vai ver.
                            </p>
                            <FloatingLabelTextarea
                                label="Observação"
                                value={observacao}
                                onChange={(e) => setObservacao(e.target.value)}
                                maxLength={OBSERVACAO_MAX}
                                rows={3}
                            />
                            <div className="flex gap-2 justify-end mt-3">
                                <Button variant="outline" size="sm" onClick={cancelPending} disabled={uploading}>Cancelar</Button>
                                <Button variant="primary" size="sm" onClick={handleSend} disabled={uploading}>
                                    <Upload className="w-4 h-4 mr-1" />
                                    {uploading ? 'Enviando…' : 'Enviar comprovante'}
                                </Button>
                            </div>
                        </div>
                    )}
                    {isLoading ? (
                        <div className="flex items-center justify-center h-32">
                            <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-brand" />
                        </div>
                    ) : receipts.length === 0 ? (
                        <div className="text-center py-12 text-text-secondary">
                            <FileText className="w-10 h-10 mx-auto mb-2 opacity-30" />
                            <p className="text-body-md">Nenhum comprovante enviado</p>
                            <p className="text-caption mt-1">Clique em Upload para adicionar</p>
                        </div>
                    ) : (
                        <table className="w-full text-body-md">
                            <thead>
                                <tr className="border-b border-light-400">
                                    <th className="text-left pb-2 text-text-secondary text-label-bold uppercase tracking-wider">Arquivo</th>
                                    <th className="text-left pb-2 text-text-secondary text-label-bold uppercase tracking-wider">Data</th>
                                    <th className="text-left pb-2 text-text-secondary text-label-bold uppercase tracking-wider">Status</th>
                                    {canManage && <th className="text-right pb-2 text-text-secondary text-label-bold uppercase tracking-wider">Ações</th>}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-light-400">
                                {receipts.map((receipt: any) => {
                                    const info = STATUS_INFO[receipt.status] ?? STATUS_INFO.pendente;
                                    return (
                                        <tr key={receipt.id} className="hover:bg-light-200">
                                            <td className="py-3 pr-4">
                                                <button
                                                    type="button"
                                                    onClick={() => openReceiptFile(receipt.id)}
                                                    className="text-brand hover:underline truncate max-w-[180px] block text-left"
                                                    title={receipt.fileName}
                                                >
                                                    {receipt.fileName}
                                                </button>
                                                <ReceiptNote notes={receipt.notes} className="mt-1 max-w-xs" />
                                            </td>
                                            <td className="py-3 pr-4 text-text-secondary whitespace-nowrap">
                                                {formatDate(receipt.uploadedAt)}
                                            </td>
                                            <td className="py-3 pr-4">
                                                <Badge variant={info.variant} icon={info.icon}>
                                                    {info.label}
                                                </Badge>
                                            </td>
                                            {canManage && (
                                                <td className="py-3 text-right">
                                                    {receipt.status === 'pendente' && (
                                                        <div className="flex gap-2 justify-end">
                                                            <Button
                                                                size="sm"
                                                                variant="outline"
                                                                disabled={updatingId === receipt.id}
                                                                onClick={() => handleUpdateStatus(receipt.id, 'validado')}
                                                                className="text-status-green border-status-green hover:bg-status-green/10"
                                                            >
                                                                <CheckCircle className="w-3 h-3 mr-1" />
                                                                Validar
                                                            </Button>
                                                            <Button
                                                                size="sm"
                                                                variant="outline"
                                                                disabled={updatingId === receipt.id}
                                                                onClick={() => handleUpdateStatus(receipt.id, 'rejeitado')}
                                                                className="text-status-red border-status-red hover:bg-status-red/10"
                                                            >
                                                                <XCircle className="w-3 h-3 mr-1" />
                                                                Rejeitar
                                                            </Button>
                                                        </div>
                                                    )}
                                                </td>
                                            )}
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    )}
                </div>
            </div>
        </div>
    );
}
