'use client';

import { CheckCircle, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';

interface CustomerManualApprovalModalProps {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: () => Promise<void>;
}

// Simplificado ao nível da negociação — o backend ainda não vincula parcelas
// individuais a uma negociação (negotiation_installments), então a aprovação
// manual marca a negociação inteira como recuperada.
export function CustomerManualApprovalModal({ isOpen, onClose, onConfirm }: CustomerManualApprovalModalProps) {
    if (!isOpen) return null;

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
                            Você está prestes a aprovar manualmente o pagamento integral desta negociação.
                        </p>
                    </div>

                    <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mb-6">
                        <p className="text-yellow-800 text-sm">
                            ⚠️ Esta ação irá marcar a negociação como concluída e totalmente recuperada,
                            sem a necessidade de comprovante. Certifique-se de que o pagamento foi
                            realmente recebido antes de aprovar.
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
