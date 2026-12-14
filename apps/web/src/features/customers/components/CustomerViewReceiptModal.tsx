'use client';

import { useEffect, useState } from 'react';
import { FileText, Download, X } from 'lucide-react';
import { receiptsService } from '@/features/receipts/services/receipts.service';
import { formatDate } from '@/lib/utils/formatters';
import { Button } from '@/components/ui/Button';

interface LocalReceipt {
    id: string;
    negotiationId: string;
    fileName: string;
    fileType: string;
    fileData: string;
    uploadedBy: string;
    uploadedAt: string;
    notes?: string | null;
}

interface CustomerViewReceiptModalProps {
    isOpen: boolean;
    receipt: LocalReceipt | null;
    onClose: () => void;
}

export function CustomerViewReceiptModal({ isOpen, receipt, onClose }: CustomerViewReceiptModalProps) {
    // URL do arquivo pedida na hora de abrir. A `fileData` que vem da listagem é
    // uma URL do S3 que expira em 15 min; com a tela aberta há mais tempo a imagem
    // não carregava e era preciso recarregar a página. Data URI (enviado nesta
    // sessão, ou ambiente sem S3) não expira e é usado direto.
    const receiptId = isOpen ? receipt?.id ?? null : null;
    const storedData = receipt?.fileData ?? '';
    const [fresh, setFresh] = useState<{ id: string; url: string; mimeType: string | null } | null>(null);
    // Id do comprovante cuja URL falhou — amarrado ao id para não vazar o erro de
    // um comprovante para o próximo aberto.
    const [failedId, setFailedId] = useState<string | null>(null);

    useEffect(() => {
        if (!receiptId || storedData.startsWith('data:')) return;
        let cancelado = false;
        receiptsService.getFile(receiptId)
            .then(({ url, mimeType }) => { if (!cancelado) setFresh({ id: receiptId, url, mimeType }); })
            .catch(() => { if (!cancelado) setFailedId(receiptId); });
        return () => { cancelado = true; };
    }, [receiptId, storedData]);

    if (!isOpen || !receipt) return null;

    const isDataUri = receipt.fileData.startsWith('data:');
    const freshForThis = fresh?.id === receipt.id ? fresh : null;
    const loadError = !isDataUri && !freshForThis && failedId === receipt.id;
    const fileUrl = isDataUri ? receipt.fileData : freshForThis?.url ?? '';
    const fileType = receipt.fileType || freshForThis?.mimeType || '';
    const loading = !isDataUri && !fileUrl && !loadError;

    return (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
            <div className="bg-white rounded-sm shadow-xl max-w-4xl w-full max-h-[90vh] overflow-y-auto">
                <div className="p-6">
                    <div className="flex items-center justify-between mb-4">
                        <h2 className="text-text-primary">Comprovante de Pagamento</h2>
                        <button onClick={onClose} className="p-2 text-text-secondary hover:bg-light-200 rounded-sm transition-colors" title="Fechar">
                            <X className="w-5 h-5" />
                        </button>
                    </div>

                    <div className="bg-light-200 rounded-sm p-4 mb-4">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-body-md">
                            <div>
                                <p className="text-text-secondary">Nome do Arquivo</p>
                                <p className="text-text-primary">{receipt.fileName}</p>
                            </div>
                            <div>
                                <p className="text-text-secondary">Enviado por</p>
                                <p className="text-text-primary">{receipt.uploadedBy}</p>
                            </div>
                            <div>
                                <p className="text-text-secondary">Data do Upload</p>
                                <p className="text-text-primary">{formatDate(receipt.uploadedAt)}</p>
                            </div>
                        </div>
                        {receipt.notes && (
                            <div className="mt-4 text-body-md">
                                <p className="text-text-secondary">Observação</p>
                                <p className="text-text-primary whitespace-pre-wrap break-words">{receipt.notes}</p>
                            </div>
                        )}
                    </div>

                    {(receipt.fileData || loadError) && (
                        <div className="mb-4">
                            <p className="text-text-primary text-body-md mb-2">Comprovante</p>
                            <div className="w-full bg-light-200 rounded-sm overflow-hidden flex items-center justify-center" style={{ minHeight: '500px' }}>
                                {loading ? (
                                    <p className="text-text-secondary text-body-md" role="status">Carregando comprovante…</p>
                                ) : loadError ? (
                                    <p className="text-status-red text-body-md" role="alert">Não foi possível carregar o comprovante. Feche e abra de novo.</p>
                                ) : fileType.startsWith('image/') ? (
                                    <img src={fileUrl} alt="Comprovante" className="max-w-full max-h-[500px] object-contain" />
                                ) : (
                                    <div className="text-center p-8">
                                        <FileText className="w-16 h-16 text-text-secondary mx-auto mb-4" />
                                        <p className="text-text-secondary mb-4">Arquivo PDF</p>
                                        <a
                                            href={fileUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            download={receipt.fileName}
                                            className="inline-flex items-center gap-2 px-4 py-2 bg-[#0066ff] text-white rounded-sm hover:bg-[#0052cc] transition-colors"
                                        >
                                            <Download className="w-4 h-4" />Baixar PDF
                                        </a>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    <div className="flex gap-3 justify-end">
                        {fileUrl && (
                            <a
                                href={fileUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                download={receipt.fileName}
                                className="inline-flex items-center gap-2 px-4 py-2 border border-light-400 text-text-primary rounded-sm hover:bg-light-200 transition-colors"
                            >
                                <Download className="w-4 h-4" />Baixar
                            </a>
                        )}
                        <Button variant="ghost" onClick={onClose}>Fechar</Button>
                    </div>
                </div>
            </div>
        </div>
    );
}
