'use client';

import { FileText, Download, X } from 'lucide-react';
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
}

interface CustomerViewReceiptModalProps {
    isOpen: boolean;
    receipt: LocalReceipt | null;
    onClose: () => void;
}

export function CustomerViewReceiptModal({ isOpen, receipt, onClose }: CustomerViewReceiptModalProps) {
    if (!isOpen || !receipt) return null;

    return (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
            <div className="bg-white rounded-lg shadow-xl max-w-4xl w-full max-h-[90vh] overflow-y-auto">
                <div className="p-6">
                    <div className="flex items-center justify-between mb-4">
                        <h2 className="text-gray-900">Comprovante de Pagamento</h2>
                        <button onClick={onClose} className="p-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors" title="Fechar">
                            <X className="w-5 h-5" />
                        </button>
                    </div>

                    <div className="bg-gray-50 rounded-lg p-4 mb-4">
                        <div className="grid grid-cols-3 gap-4 text-sm">
                            <div>
                                <p className="text-gray-500">Nome do Arquivo</p>
                                <p className="text-gray-900">{receipt.fileName}</p>
                            </div>
                            <div>
                                <p className="text-gray-500">Enviado por</p>
                                <p className="text-gray-900">{receipt.uploadedBy}</p>
                            </div>
                            <div>
                                <p className="text-gray-500">Data do Upload</p>
                                <p className="text-gray-900">{formatDate(receipt.uploadedAt)}</p>
                            </div>
                        </div>
                    </div>

                    {receipt.fileData && (
                        <div className="mb-4">
                            <p className="text-gray-700 text-sm mb-2">Comprovante</p>
                            <div className="w-full bg-gray-100 rounded-lg overflow-hidden flex items-center justify-center" style={{ minHeight: '500px' }}>
                                {receipt.fileType && receipt.fileType.startsWith('image/') ? (
                                    <img src={receipt.fileData} alt="Comprovante" className="max-w-full max-h-[500px] object-contain" />
                                ) : (
                                    <div className="text-center p-8">
                                        <FileText className="w-16 h-16 text-gray-400 mx-auto mb-4" />
                                        <p className="text-gray-600 mb-4">Arquivo PDF</p>
                                        <a
                                            href={receipt.fileData}
                                            download={receipt.fileName}
                                            className="inline-flex items-center gap-2 px-4 py-2 bg-[#0066ff] text-white rounded-md hover:bg-[#0052cc] transition-colors"
                                        >
                                            <Download className="w-4 h-4" />Baixar PDF
                                        </a>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    <div className="flex gap-3 justify-end">
                        {receipt.fileData && (
                            <a
                                href={receipt.fileData}
                                download={receipt.fileName}
                                className="inline-flex items-center gap-2 px-4 py-2 border border-gray-300 text-gray-700 rounded-md hover:bg-gray-50 transition-colors"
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
