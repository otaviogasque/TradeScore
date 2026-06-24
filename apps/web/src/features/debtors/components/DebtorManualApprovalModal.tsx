'use client';

import { CheckCircle, X } from 'lucide-react';
import { NegotiationInstallment } from '@/types';
import { formatCurrency, formatDate } from '@/lib/utils/formatters';
import { Button } from '@/components/ui/Button';

interface DebtorManualApprovalModalProps {
    isOpen: boolean;
    installment: NegotiationInstallment | null;
    onClose: () => void;
    onConfirm: () => Promise<void>;
}

export function DebtorManualApprovalModal({ isOpen, installment, onClose, onConfirm }: DebtorManualApprovalModalProps) {
    if (!isOpen || !installment) return null;

    return (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
            <div className="bg-white rounded-lg shadow-xl max-w-lg w-full">
                <div className="p-6">
                    <div className="flex items-center justify-between mb-6">
                        <h2 className="text-gray-900">Aprovar Pagamento Manualmente</h2>
                        <button onClick={onClose} className="p-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors" title="Fechar">
                            <X className="w-5 h-5" />
                        </button>
                    </div>

                    <div className="mb-6">
                        <p className="text-gray-700 mb-4">
                            Você está prestes a aprovar manualmente o pagamento da seguinte parcela:
                        </p>
                        <div className="bg-gray-50 rounded-lg p-4 space-y-3">
                            <div className="flex justify-between items-center">
                                <span className="text-gray-600">Parcela</span>
                                <span className="text-gray-900 font-medium">{installment.numero}</span>
                            </div>
                            <div className="flex justify-between items-center">
                                <span className="text-gray-600">Vencimento</span>
                                <span className="text-gray-900">{installment.dueDate ? formatDate(installment.dueDate) : '-'}</span>
                            </div>
                            <div className="flex justify-between items-center">
                                <span className="text-gray-600">Valor</span>
                                <span className="text-gray-900 font-semibold">{formatCurrency(installment.valor)}</span>
                            </div>
                        </div>
                    </div>

                    <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mb-6">
                        <p className="text-yellow-800 text-sm">
                            ⚠️ Esta ação irá marcar a parcela como paga sem a necessidade de comprovante.
                            Certifique-se de que o pagamento foi realmente recebido antes de aprovar.
                        </p>
                    </div>

                    <div className="flex gap-3 justify-end">
                        <Button variant="outline" icon={X} onClick={onClose}>Cancelar</Button>
                        <Button variant="primary" icon={CheckCircle} onClick={onConfirm}>Aprovar Pagamento</Button>
                    </div>
                </div>
            </div>
        </div>
    );
}
