'use client';

import { useState } from 'react';
import { PaymentMethod } from '@/types';
import { X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { FloatingLabelSelect } from '@/components/ui/FloatingLabelInput';

interface AddPaymentMethodModalProps {
    isOpen: boolean;
    availablePaymentMethods: PaymentMethod[];
    onClose: () => void;
    onAdd: (paymentMethod: PaymentMethod) => void;
    title?: string;
    hint?: string;
}

export function AddPaymentMethodModal({ isOpen, availablePaymentMethods, onClose, onAdd, title = 'Adicionar Forma de Pagamento', hint }: AddPaymentMethodModalProps) {
    const [selectedId, setSelectedId] = useState('');

    if (!isOpen) return null;

    const handleAdd = () => {
        if (!selectedId) { toast.error('Por favor, selecione uma forma de pagamento.'); return; }
        const method = availablePaymentMethods.find(pm => pm.id === selectedId);
        if (!method) return;
        onAdd(method);
        setSelectedId('');
    };

    const handleClose = () => {
        setSelectedId('');
        onClose();
    };

    return (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) handleClose(); }}>
            <div className="bg-white rounded-sm shadow-xl w-full max-w-md p-6">
                <h2 className="text-text-primary mb-2">{title}</h2>
                {hint ? <p className="text-body-md text-text-secondary mb-4">{hint}</p> : <div className="mb-4" />}
                <FloatingLabelSelect
                    label="Forma de Pagamento"
                    value={selectedId}
                    onChange={(e) => setSelectedId(e.target.value)}
                >
                    <option value="" disabled hidden></option>
                    {availablePaymentMethods.map((pm) => (
                        <option key={pm.id} value={pm.id}>{pm.name} (até {pm.maxInstallments}x)</option>
                    ))}
                </FloatingLabelSelect>
                <div className="flex gap-3 mt-6">
                    <Button variant="outline" icon={X} onClick={handleClose} className="flex-1">Cancelar</Button>
                    <Button variant="primary" onClick={handleAdd} className="flex-1" disabled={!selectedId}>Selecionar</Button>
                </div>
            </div>
        </div>
    );
}
