'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { Link as LinkIcon, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { FloatingLabelInput } from '@/components/ui/FloatingLabelInput';
import { billingService } from '../services/billing.service';
import { Charge } from '../types/charge.types';

interface FormState {
    amount: string;
    description: string;
}

const DEFAULT_FORM: FormState = { amount: '', description: '' };

interface CieloCardChargeLinkModalProps {
    isOpen: boolean;
    negotiationId: string;
    onClose: () => void;
    onCreated: (charge: Charge) => void;
}

// Cria a cobrança de cartão via Cielo SEM dado de cartão — igual ao fluxo do
// cartão Asaas: o operador escolhe o método/valor agora, e o cliente final
// preenche o cartão depois pelo link do checkout público (apps/checkout). Não
// confundir com o modal "Cobrar com Cielo" (CieloCardChargeModal), que é a
// cobrança imediata assistida pelo operador, com dado de cartão já em mãos.
export function CieloCardChargeLinkModal({ isOpen, negotiationId, onClose, onCreated }: CieloCardChargeLinkModalProps) {
    const [formData, setFormData] = useState<FormState>(DEFAULT_FORM);
    const [isSubmitting, setIsSubmitting] = useState(false);

    if (!isOpen) return null;

    const handleClose = () => {
        setFormData(DEFAULT_FORM);
        onClose();
    };

    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();

        const amount = Number(formData.amount);
        if (!amount || amount <= 0) {
            toast.error('Informe um valor válido.');
            return;
        }

        setIsSubmitting(true);
        try {
            const charge = await billingService.createPendingCieloCardCharge({
                negotiationId,
                amount,
                description: formData.description || undefined,
            });
            toast.success('Cobrança de cartão (Cielo) criada — gere o link de pagamento para enviar ao cliente.');
            onCreated({ ...charge, negotiationId });
            handleClose();
        } catch {
            toast.error('Erro ao criar a cobrança.');
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div
            className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50"
            onMouseDown={(e) => { if (e.target === e.currentTarget) handleClose(); }}
        >
            <div className="bg-white rounded-lg shadow-xl max-w-md w-full">
                <div className="p-6">
                    <h2 className="text-gray-900 mb-1">Cartão de crédito via Cielo (link)</h2>
                    <p className="text-gray-500 text-sm mb-6">
                        O cliente final preenche os dados do cartão pelo link público do checkout — nenhum
                        dado de cartão é informado aqui.
                    </p>

                    <form onSubmit={handleSubmit} className="space-y-4">
                        <FloatingLabelInput
                            label="Valor (R$)"
                            type="number"
                            step="0.01"
                            min="0.01"
                            value={formData.amount}
                            onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                            required
                        />
                        <FloatingLabelInput
                            label="Descrição (opcional)"
                            type="text"
                            value={formData.description}
                            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                        />

                        <div className="flex gap-3 justify-end pt-4 border-t">
                            <Button type="button" variant="outline" icon={X} onClick={handleClose}>
                                Cancelar
                            </Button>
                            <Button type="submit" variant="primary" icon={LinkIcon} loading={isSubmitting}>
                                {isSubmitting ? 'Criando...' : 'Criar cobrança'}
                            </Button>
                        </div>
                    </form>
                </div>
            </div>
        </div>
    );
}
