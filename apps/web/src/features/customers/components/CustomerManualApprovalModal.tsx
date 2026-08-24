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
            <div className="bg-white rounded-sm shadow-xl max-w-lg w-full">
                <div className="p-6">
                    <div className="flex items-center justify-between mb-6">
                        <h2 className="text-text-primary">Aprovar Pagamento Manualmente</h2>
                        <button onClick={onClose} className="p-2 text-text-secondary hover:bg-light-200 rounded-sm transition-colors" title="Fechar">
                            <X className="w-5 h-5" />
                        </button>
                    </div>

                    <div className="mb-6">
                        <p className="text-text-primary mb-4">
                            Você está prestes a aprovar manualmente o pagamento integral desta negociação.
                        </p>
                    </div>

                    {/* O texto dizia "sem a necessidade de comprovante", em contradição
                        direta com o botão que abre este modal — desabilitado justamente
                        até haver comprovante anexado ("Anexe o comprovante antes de
                        aprovar manualmente", ver CustomerNegotiations). Corrigido em
                        14/08/2026 para descrever a regra real. */}
                    <div className="bg-status-orange/10 border border-status-orange rounded-sm p-4 mb-6">
                        <p className="text-black text-body-md">
                            ⚠️ Esta ação irá marcar a negociação como <strong>concluída e totalmente
                            recuperada</strong>, e vai lançar a comissão de quem negociou. O comprovante
                            anexado não passa pela validação da liderança neste fluxo, então
                            certifique-se de que o pagamento foi realmente recebido antes de aprovar.
                            Esta ação não pode ser desfeita.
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
