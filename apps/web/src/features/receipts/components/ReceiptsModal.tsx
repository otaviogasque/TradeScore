'use client';

import { useState, useEffect, useRef } from 'react';
import { User } from '@/types';
import { receiptsService } from '@/features/receipts/services/receipts.service';
import { formatDate } from '@/lib/utils/formatters';
import { X, FileText, Upload, CheckCircle, XCircle, Clock } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { toast } from 'sonner';

interface ReceiptsModalProps {
    negotiationId: string;
    debtorName: string;
    currentUser: User;
    onClose: () => void;
}

const STATUS_INFO: Record<string, { label: string; color: string; icon: any }> = {
    pendente:  { label: 'Pendente',  color: 'bg-[#ff9100]/10 text-[#ff9100] border border-[#ff9100]', icon: Clock },
    validado:  { label: 'Validado',  color: 'bg-[#00e676]/10 text-[#00e676] border border-[#00e676]', icon: CheckCircle },
    rejeitado: { label: 'Rejeitado', color: 'bg-[#ff0000]/10 text-[#ff0000] border border-[#ff0000]', icon: XCircle },
};

export function ReceiptsModal({ negotiationId, debtorName, currentUser, onClose }: ReceiptsModalProps) {
    const [receipts, setReceipts] = useState<any[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [uploading, setUploading] = useState(false);
    const [updatingId, setUpdatingId] = useState<string | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const canManage = currentUser.role === 'admin' || currentUser.role === 'gestor';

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
        const file = e.target.files?.[0];
        if (!file) return;

        setUploading(true);
        try {
            const dataUrl = await new Promise<string>((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(reader.result as string);
                reader.onerror = reject;
                reader.readAsDataURL(file);
            });
            await receiptsService.create({ negotiationId, fileUrl: dataUrl, fileName: file.name });
            toast.success('Comprovante enviado com sucesso');
            await fetchReceipts();
        } catch {
            toast.error('Erro ao enviar comprovante');
        } finally {
            setUploading(false);
            if (fileInputRef.current) fileInputRef.current.value = '';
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
            <div className="bg-white rounded-lg shadow-xl w-full max-w-2xl max-h-[80vh] flex flex-col">
                {/* Header */}
                <div className="flex items-center justify-between p-5 border-b">
                    <div className="flex items-center gap-2">
                        <FileText className="w-5 h-5 text-blue-600" />
                        <div>
                            <h2 className="text-gray-900 font-semibold">Comprovantes</h2>
                            <p className="text-xs text-gray-500">{debtorName}</p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/jpeg,image/png,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                            className="hidden"
                            onChange={handleFileChange}
                        />
                        <Button
                            variant="primary"
                            size="sm"
                            disabled={uploading}
                            onClick={() => fileInputRef.current?.click()}
                        >
                            <Upload className="w-4 h-4 mr-1" />
                            {uploading ? 'Enviando…' : 'Upload'}
                        </Button>
                        <button onClick={onClose} className="p-1 rounded hover:bg-gray-100 text-gray-500">
                            <X className="w-5 h-5" />
                        </button>
                    </div>
                </div>

                {/* Body */}
                <div className="flex-1 overflow-y-auto p-5">
                    {isLoading ? (
                        <div className="flex items-center justify-center h-32">
                            <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600" />
                        </div>
                    ) : receipts.length === 0 ? (
                        <div className="text-center py-12 text-gray-400">
                            <FileText className="w-10 h-10 mx-auto mb-2 opacity-30" />
                            <p className="text-sm">Nenhum comprovante enviado</p>
                            <p className="text-xs mt-1">Clique em Upload para adicionar</p>
                        </div>
                    ) : (
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="border-b border-gray-100">
                                    <th className="text-left pb-2 text-[#808080] text-[10px] font-bold uppercase tracking-wider">Arquivo</th>
                                    <th className="text-left pb-2 text-[#808080] text-[10px] font-bold uppercase tracking-wider">Data</th>
                                    <th className="text-left pb-2 text-[#808080] text-[10px] font-bold uppercase tracking-wider">Status</th>
                                    {canManage && <th className="text-right pb-2 text-[#808080] text-[10px] font-bold uppercase tracking-wider">Ações</th>}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-50">
                                {receipts.map((receipt: any) => {
                                    const info = STATUS_INFO[receipt.status] ?? STATUS_INFO.pendente;
                                    const StatusIcon = info.icon;
                                    return (
                                        <tr key={receipt.id} className="hover:bg-gray-50">
                                            <td className="py-3 pr-4">
                                                <a
                                                    href={receipt.fileUrl}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="text-blue-600 hover:underline font-medium truncate max-w-[180px] block"
                                                >
                                                    {receipt.fileName}
                                                </a>
                                            </td>
                                            <td className="py-3 pr-4 text-gray-500 whitespace-nowrap">
                                                {formatDate(receipt.uploadedAt)}
                                            </td>
                                            <td className="py-3 pr-4">
                                                <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-sm font-normal ${info.color}`}>
                                                    <StatusIcon className="w-3 h-3" />
                                                    {info.label}
                                                </span>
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
                                                                className="text-green-600 border-green-300 hover:bg-green-50"
                                                            >
                                                                <CheckCircle className="w-3 h-3 mr-1" />
                                                                Validar
                                                            </Button>
                                                            <Button
                                                                size="sm"
                                                                variant="outline"
                                                                disabled={updatingId === receipt.id}
                                                                onClick={() => handleUpdateStatus(receipt.id, 'rejeitado')}
                                                                className="text-red-600 border-red-300 hover:bg-red-50"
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
