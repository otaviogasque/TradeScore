'use client';

import { useState, useEffect } from 'react';
import { Upload, X, FileText, CheckCircle } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { toast } from 'sonner';
import { prepareReceiptFile, RECEIPT_ACCEPT, RECEIPT_SHRUNK_MESSAGE } from '@/features/receipts/utils/receipt-file';
import { FloatingLabelTextarea } from '@/components/ui/FloatingLabelInput';
import { OBSERVACAO_MAX } from '@/lib/utils/observacao';

interface CustomerReceiptUploadModalProps {
    isOpen: boolean;
    onClose: () => void;
    /** notes: observação opcional de quem envia (abatimento, pagamento parcial...). */
    onConfirm: (file: File, fileData: string, notes?: string) => Promise<void>;
}

export function CustomerReceiptUploadModal({ isOpen, onClose, onConfirm }: CustomerReceiptUploadModalProps) {
    const [uploadedFile, setUploadedFile] = useState<File | null>(null);
    const [filePreview, setFilePreview] = useState<string>('');
    const [showConfirmStep, setShowConfirmStep] = useState(false);
    const [observacao, setObservacao] = useState('');

    useEffect(() => {
        if (!isOpen) {
            setUploadedFile(null);
            setFilePreview('');
            setShowConfirmStep(false);
            setObservacao('');
        }
    }, [isOpen]);

    useEffect(() => {
        const handlePaste = (e: ClipboardEvent) => {
            if (!isOpen) return;
            const items = e.clipboardData?.items;
            if (!items) return;
            for (let i = 0; i < items.length; i++) {
                if (items[i].type.startsWith('image/')) {
                    const file = items[i].getAsFile();
                    if (file) { applyFile(file); break; }
                }
            }
        };
        if (isOpen) {
            window.addEventListener('paste', handlePaste);
            return () => window.removeEventListener('paste', handlePaste);
        }
    }, [isOpen]);

    const applyFile = async (original: File) => {
        // Arrastar e colar passam por fora do `accept` do input — confere aqui.
        // Imagem acima de 3 MB (print em PNG, foto) é reduzida em vez de recusada.
        const preparado = await prepareReceiptFile(original);
        if ('error' in preparado) {
            toast.error(preparado.error);
            return;
        }
        const { file, shrunk } = preparado;
        if (shrunk) toast.info(RECEIPT_SHRUNK_MESSAGE);
        setUploadedFile(file);
        if (file.type.startsWith('image/')) {
            const reader = new FileReader();
            reader.onloadend = () => setFilePreview(reader.result as string);
            reader.readAsDataURL(file);
        } else {
            setFilePreview('');
        }
    };

    const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        e.stopPropagation();
        const file = e.dataTransfer.files?.[0];
        if (file) applyFile(file);
    };

    const handleConfirm = async () => {
        if (!uploadedFile) return;
        const reader = new FileReader();
        reader.onloadend = async () => {
            await onConfirm(uploadedFile, reader.result as string, observacao.trim() || undefined);
        };
        reader.readAsDataURL(uploadedFile);
    };

    if (!isOpen) return null;

    if (showConfirmStep) {
        return (
            <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-[60]" onMouseDown={(e) => { if (e.target === e.currentTarget) setShowConfirmStep(false); }}>
                <div className="bg-white rounded-sm shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
                    <div className="p-6">
                        <div className="flex items-center justify-between mb-6">
                            <h2 className="text-text-primary">Confirmar Envio de Comprovante</h2>
                            <button onClick={() => setShowConfirmStep(false)} className="p-2 text-text-secondary hover:bg-light-200 rounded-sm transition-colors" title="Fechar">
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        {uploadedFile && (
                            <div className="mb-6">
                                <h3 className="text-text-primary mb-3">Comprovante que será enviado</h3>
                                <div className="bg-light-200 rounded-sm p-4 mb-3">
                                    <div className="flex items-center gap-3">
                                        <FileText className="w-5 h-5 text-text-secondary" />
                                        <div>
                                            <p className="text-text-primary">{uploadedFile.name}</p>
                                            <p className="text-text-secondary text-body-md">{(uploadedFile.size / 1024).toFixed(2)} KB</p>
                                        </div>
                                    </div>
                                </div>
                                {filePreview && (
                                    <div className="w-full bg-light-200 rounded-sm overflow-hidden border border-light-400">
                                        <img src={filePreview} alt="Preview do comprovante" className="w-full h-auto max-h-80 object-contain" />
                                    </div>
                                )}
                            </div>
                        )}

                        {observacao.trim() && (
                            <div className="mb-6">
                                <h3 className="text-text-primary mb-2">Observação</h3>
                                <p className="bg-light-200 rounded-sm p-4 text-body-md text-text-primary whitespace-pre-wrap break-words">{observacao.trim()}</p>
                            </div>
                        )}

                        <div className="bg-status-orange/10 border border-status-orange rounded-sm p-4 mb-6">
                            <p className="text-status-orange text-body-md">⚠️ Por favor, verifique se o comprovante está correto antes de confirmar o envio.</p>
                        </div>

                        <div className="flex gap-3 justify-end pt-4 border-t">
                            <Button variant="outline" icon={X} onClick={() => setShowConfirmStep(false)}>Cancelar</Button>
                            <Button variant="primary" icon={CheckCircle} onClick={handleConfirm}>Confirmar Envio</Button>
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
            <div className="bg-white rounded-sm shadow-xl max-w-3xl w-full max-h-[90vh] overflow-y-auto">
                <div className="p-6">
                    <div className="flex items-center justify-between mb-6">
                        <h2 className="text-text-primary">Upload de Comprovante de Pagamento</h2>
                        <button onClick={onClose} className="p-2 text-text-secondary hover:bg-light-200 rounded-sm transition-colors" title="Fechar">
                            <X className="w-5 h-5" />
                        </button>
                    </div>

                    {!uploadedFile ? (
                        <>
                            <div
                                className="border-2 border-dashed border-light-400 rounded-sm p-12 text-center hover:border-[#0066ff] hover:bg-brand/10 transition-all cursor-pointer mb-4"
                                onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); }}
                                onDrop={handleDrop}
                                onClick={() => document.getElementById('file-input-receipt')?.click()}
                            >
                                <Upload className="w-16 h-16 text-text-secondary mx-auto mb-4" />
                                <p className="text-text-primary mb-2">Arraste e solte o comprovante aqui</p>
                                <p className="text-text-secondary text-body-md mb-4">ou clique para selecionar o arquivo</p>
                                <div className="flex items-center justify-center gap-4 text-caption text-text-secondary">
                                    <div className="flex items-center gap-1">
                                        <div className="px-2 py-1 bg-light-200 rounded-sm border border-light-400"><Upload className="w-3 h-3" /></div>
                                        <span>Clique</span>
                                    </div>
                                    <div className="flex items-center gap-1">
                                        <div className="px-2 py-1 bg-light-200 rounded-sm border border-light-400">Ctrl+V</div>
                                        <span>Cole da área de transferência</span>
                                    </div>
                                </div>
                            </div>
                            <input id="file-input-receipt" type="file" accept={RECEIPT_ACCEPT} onChange={(e) => { const f = e.target.files?.[0]; if (f) applyFile(f); }} className="hidden" />
                            <p className="text-center text-text-secondary text-caption">Formatos aceitos: JPG, PNG, PDF e DOCX • Tamanho máximo: 3 MB (imagens maiores são reduzidas automaticamente)</p>
                        </>
                    ) : (
                        <div className="mb-6">
                            <div className="flex items-center justify-between mb-3">
                                <p className="text-text-primary">Arquivo selecionado</p>
                                <button onClick={() => { setUploadedFile(null); setFilePreview(''); }} className="text-body-md text-black hover:opacity-70 flex items-center gap-1">
                                    <X className="w-4 h-4" />Remover
                                </button>
                            </div>
                            {filePreview ? (
                                <div className="w-full bg-light-200 rounded-sm overflow-hidden border border-light-400">
                                    <img src={filePreview} alt="Preview" className="w-full h-auto max-h-96 object-contain" />
                                </div>
                            ) : (
                                <div className="w-full bg-light-200 rounded-sm p-8 text-center border border-light-400">
                                    <FileText className="w-16 h-16 text-text-secondary mx-auto mb-3" />
                                    <p className="text-text-primary">{uploadedFile.name}</p>
                                    <p className="text-text-secondary text-body-md">{(uploadedFile.size / 1024).toFixed(2)} KB</p>
                                </div>
                            )}
                        </div>
                    )}

                    <div className="mb-2">
                        <p className="text-text-secondary text-body-md mb-3">
                            Observação (opcional): casos específicos como abatimento ou pagamento parcial. Quem validar o comprovante vai ver.
                        </p>
                        <FloatingLabelTextarea
                            label="Observação"
                            value={observacao}
                            onChange={(e) => setObservacao(e.target.value)}
                            maxLength={OBSERVACAO_MAX}
                            rows={3}
                        />
                    </div>

                    <div className="flex gap-3 justify-end pt-4 border-t">
                        <Button variant="outline" icon={X} onClick={onClose}>Cancelar</Button>
                        <Button variant="primary" icon={Upload} onClick={() => setShowConfirmStep(true)} disabled={!uploadedFile}>
                            Revisar e Enviar
                        </Button>
                    </div>
                </div>
            </div>
        </div>
    );
}
