'use client';

import { useState, useEffect } from 'react';
import { Upload, X, FileText, CheckCircle } from 'lucide-react';
import { NegotiationInstallment } from '@/types';
import { formatCurrency, formatDate } from '@/lib/utils/formatters';
import { Button } from '@/components/ui/Button';

interface DebtorReceiptUploadModalProps {
    isOpen: boolean;
    installment: NegotiationInstallment | null;
    onClose: () => void;
    onConfirm: (file: File, fileData: string) => Promise<void>;
}

export function DebtorReceiptUploadModal({ isOpen, installment, onClose, onConfirm }: DebtorReceiptUploadModalProps) {
    const [uploadedFile, setUploadedFile] = useState<File | null>(null);
    const [filePreview, setFilePreview] = useState<string>('');
    const [showConfirmStep, setShowConfirmStep] = useState(false);

    useEffect(() => {
        if (!isOpen) {
            setUploadedFile(null);
            setFilePreview('');
            setShowConfirmStep(false);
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

    const applyFile = (file: File) => {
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
        if (file && (file.type.startsWith('image/') || file.type === 'application/pdf')) applyFile(file);
    };

    const handleConfirm = async () => {
        if (!uploadedFile) return;
        const reader = new FileReader();
        reader.onloadend = async () => {
            await onConfirm(uploadedFile, reader.result as string);
        };
        reader.readAsDataURL(uploadedFile);
    };

    if (!isOpen || !installment) return null;

    if (showConfirmStep) {
        return (
            <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-[60]" onMouseDown={(e) => { if (e.target === e.currentTarget) setShowConfirmStep(false); }}>
                <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
                    <div className="p-6">
                        <div className="flex items-center justify-between mb-6">
                            <h2 className="text-gray-900">Confirmar Envio de Comprovante</h2>
                            <button onClick={() => setShowConfirmStep(false)} className="p-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors" title="Fechar">
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <div className="bg-blue-50 rounded-lg p-4 mb-6">
                            <h3 className="text-gray-700 mb-3">Informações da Parcela</h3>
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <p className="text-gray-600 text-sm">Número da Parcela</p>
                                    <p className="text-gray-900">Parcela nº {installment.numero}</p>
                                </div>
                                <div>
                                    <p className="text-gray-600 text-sm">Valor</p>
                                    <p className="text-gray-900">{formatCurrency(installment.valor)}</p>
                                </div>
                                <div>
                                    <p className="text-gray-600 text-sm">Vencimento</p>
                                    <p className="text-gray-900">{installment.dueDate ? formatDate(installment.dueDate) : '-'}</p>
                                </div>
                                <div>
                                    <p className="text-gray-600 text-sm">Forma de Pagamento</p>
                                    <p className="text-gray-900">{installment.paymentMethod || '-'}</p>
                                </div>
                            </div>
                        </div>

                        {uploadedFile && (
                            <div className="mb-6">
                                <h3 className="text-gray-700 mb-3">Comprovante que será enviado</h3>
                                <div className="bg-gray-50 rounded-lg p-4 mb-3">
                                    <div className="flex items-center gap-3">
                                        <FileText className="w-5 h-5 text-gray-500" />
                                        <div>
                                            <p className="text-gray-900">{uploadedFile.name}</p>
                                            <p className="text-gray-500 text-sm">{(uploadedFile.size / 1024).toFixed(2)} KB</p>
                                        </div>
                                    </div>
                                </div>
                                {filePreview && (
                                    <div className="w-full bg-gray-100 rounded-lg overflow-hidden border border-gray-200">
                                        <img src={filePreview} alt="Preview do comprovante" className="w-full h-auto max-h-80 object-contain" />
                                    </div>
                                )}
                            </div>
                        )}

                        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mb-6">
                            <p className="text-yellow-800 text-sm">⚠️ Por favor, verifique se o comprovante está correto antes de confirmar o envio.</p>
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
            <div className="bg-white rounded-lg shadow-xl max-w-3xl w-full max-h-[90vh] overflow-y-auto">
                <div className="p-6">
                    <div className="flex items-center justify-between mb-6">
                        <h2 className="text-gray-900">Upload de Comprovante de Pagamento</h2>
                        <button onClick={onClose} className="p-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors" title="Fechar">
                            <X className="w-5 h-5" />
                        </button>
                    </div>

                    <div className="bg-blue-50 rounded-lg p-4 mb-6">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-gray-700 text-sm">Parcela nº {installment.numero}</p>
                                <p className="text-gray-900 text-lg">{formatCurrency(installment.valor)}</p>
                            </div>
                            <div className="text-right">
                                <p className="text-gray-700 text-sm">Vencimento</p>
                                <p className="text-gray-900">{installment.dueDate ? formatDate(installment.dueDate) : '-'}</p>
                            </div>
                        </div>
                    </div>

                    {!uploadedFile ? (
                        <>
                            <div
                                className="border-2 border-dashed border-gray-300 rounded-lg p-12 text-center hover:border-[#0066ff] hover:bg-blue-50 transition-all cursor-pointer mb-4"
                                onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); }}
                                onDrop={handleDrop}
                                onClick={() => document.getElementById('file-input-receipt')?.click()}
                            >
                                <Upload className="w-16 h-16 text-gray-400 mx-auto mb-4" />
                                <p className="text-gray-900 mb-2">Arraste e solte o comprovante aqui</p>
                                <p className="text-gray-500 text-sm mb-4">ou clique para selecionar o arquivo</p>
                                <div className="flex items-center justify-center gap-4 text-xs text-gray-500">
                                    <div className="flex items-center gap-1">
                                        <div className="px-2 py-1 bg-gray-100 rounded border border-gray-300"><Upload className="w-3 h-3" /></div>
                                        <span>Clique</span>
                                    </div>
                                    <div className="flex items-center gap-1">
                                        <div className="px-2 py-1 bg-gray-100 rounded border border-gray-300">Ctrl+V</div>
                                        <span>Cole da área de transferência</span>
                                    </div>
                                </div>
                            </div>
                            <input id="file-input-receipt" type="file" accept="image/jpeg,image/png,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={(e) => { const f = e.target.files?.[0]; if (f) applyFile(f); }} className="hidden" />
                            <p className="text-center text-gray-500 text-xs">Formatos aceitos: JPG, PNG, PDF e DOCX • Tamanho máximo: 7.5MB</p>
                        </>
                    ) : (
                        <div className="mb-6">
                            <div className="flex items-center justify-between mb-3">
                                <p className="text-gray-700">Arquivo selecionado</p>
                                <button onClick={() => { setUploadedFile(null); setFilePreview(''); }} className="text-sm text-red-600 hover:text-red-700 flex items-center gap-1">
                                    <X className="w-4 h-4" />Remover
                                </button>
                            </div>
                            {filePreview ? (
                                <div className="w-full bg-gray-100 rounded-lg overflow-hidden border border-gray-200">
                                    <img src={filePreview} alt="Preview" className="w-full h-auto max-h-96 object-contain" />
                                </div>
                            ) : (
                                <div className="w-full bg-gray-100 rounded-lg p-8 text-center border border-gray-200">
                                    <FileText className="w-16 h-16 text-gray-400 mx-auto mb-3" />
                                    <p className="text-gray-700">{uploadedFile.name}</p>
                                    <p className="text-gray-500 text-sm">{(uploadedFile.size / 1024).toFixed(2)} KB</p>
                                </div>
                            )}
                        </div>
                    )}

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
