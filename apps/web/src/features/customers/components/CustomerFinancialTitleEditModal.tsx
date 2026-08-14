'use client';

import { useState, useEffect } from 'react';
import { Save, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { FloatingLabelInput } from '@/components/ui/FloatingLabelInput';
import { FloatingLabelCurrencyInput } from '@/components/ui/CurrencyInput';
import { FinancialTitle } from '@/features/customers/types/customer.types';
import { formatCurrency } from '@/lib/utils/formatters';
import { UpdateFinancialTitlePayload } from '@/features/customers/services/financial-titles.service';

// Mesmo teto de sanidade do modal de criação (CustomerFinancialTitleModal) —
// sem ele, editar o valor de uma parcela reabre a brecha de "valor infinito".
const MAX_INSTALLMENT_AMOUNT = 100_000;

interface CustomerFinancialTitleEditModalProps {
    isOpen: boolean;
    title: FinancialTitle | null;
    onClose: () => void;
    onConfirm: (id: string, payload: UpdateFinancialTitlePayload) => Promise<boolean>;
}

interface EditableInstallment {
    id: string;
    sequenceNumber: number;
    dueDate: string;
    amount: string;
}

export function CustomerFinancialTitleEditModal({ isOpen, title, onClose, onConfirm }: CustomerFinancialTitleEditModalProps) {
    const [description, setDescription] = useState('');
    const [editableInstallments, setEditableInstallments] = useState<EditableInstallment[]>([]);
    const [paidInstallments, setPaidInstallments] = useState<{ sequenceNumber: number; amount: number | null }[]>([]);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [amountErrors, setAmountErrors] = useState<Record<string, string>>({});

    useEffect(() => {
        if (title) {
            setDescription(title.description ?? '');
            const installments = title.installments ?? [];
            setEditableInstallments(
                installments
                    .filter(i => i.status !== 'PAID')
                    .map(i => ({
                        id: i.id,
                        sequenceNumber: i.sequenceNumber,
                        dueDate: i.dueDate.slice(0, 10),
                        amount: String(i.amount ?? ''),
                    })),
            );
            setPaidInstallments(
                installments
                    .filter(i => i.status === 'PAID')
                    .map(i => ({ sequenceNumber: i.sequenceNumber, amount: i.amount })),
            );
        }
    }, [title]);

    if (!isOpen || !title) return null;

    const updateInstallment = (id: string, field: 'dueDate' | 'amount', value: string) => {
        setEditableInstallments(prev => prev.map(i => (i.id === id ? { ...i, [field]: value } : i)));
        if (field === 'amount') setAmountErrors(prev => { const n = { ...prev }; delete n[id]; return n; });
    };

    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (isSubmitting) return;

        const errors: Record<string, string> = {};
        for (const installment of editableInstallments) {
            const amount = parseFloat(installment.amount);
            if (isNaN(amount) || amount <= 0) errors[installment.id] = 'Informe um valor válido';
            else if (amount > MAX_INSTALLMENT_AMOUNT) errors[installment.id] = 'Valor máximo por parcela: R$ 100.000,00';
        }
        if (Object.keys(errors).length > 0) {
            setAmountErrors(errors);
            return;
        }
        setAmountErrors({});
        setIsSubmitting(true);
        const success = await onConfirm(title.id, {
            description: description || undefined,
            installments: editableInstallments.map(i => ({
                id: i.id,
                dueDate: i.dueDate,
                amount: parseFloat(i.amount.replace(',', '.')),
            })),
        });
        setIsSubmitting(false);
        if (success) onClose();
    };

    return (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
            <div className="bg-white rounded-sm shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
                <div className="p-6">
                    <div className="flex items-center justify-between mb-6">
                        <h2 className="text-text-primary">Editar Dívida</h2>
                        <button onClick={onClose} className="p-2 text-text-secondary hover:bg-light-200 rounded-sm transition-colors" title="Fechar">
                            <X className="w-5 h-5" />
                        </button>
                    </div>

                    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                        <FloatingLabelInput
                            label="Descrição"
                            type="text"
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                        />

                        <div>
                            <p className="text-text-secondary text-label mb-2 uppercase tracking-wide">Parcelas</p>
                            <div className="space-y-3">
                                {editableInstallments.map(installment => (
                                    <div key={installment.id} className="grid grid-cols-[2rem_1fr_1fr] gap-3 items-start">
                                        <span className="text-text-secondary text-body-md mt-3">{installment.sequenceNumber}ª</span>
                                        <FloatingLabelInput
                                            label="Vencimento"
                                            type="date"
                                            value={installment.dueDate}
                                            onChange={(e) => updateInstallment(installment.id, 'dueDate', e.target.value)}
                                            required
                                        />
                                        <FloatingLabelCurrencyInput
                                            label="Valor"
                                            value={installment.amount}
                                            onChange={(value) => updateInstallment(installment.id, 'amount', value)}
                                            required
                                            max={MAX_INSTALLMENT_AMOUNT}
                                            error={amountErrors[installment.id]}
                                        />
                                    </div>
                                ))}
                                {editableInstallments.length === 0 && (
                                    <p className="text-text-secondary text-body-md">Nenhuma parcela editável — todas já foram pagas.</p>
                                )}
                            </div>
                        </div>

                        {paidInstallments.length > 0 && (
                            <div>
                                <p className="text-text-secondary text-label mb-2 uppercase tracking-wide">Parcelas já pagas (não editáveis)</p>
                                <div className="space-y-1">
                                    {paidInstallments.map(installment => (
                                        <p key={installment.sequenceNumber} className="text-text-secondary text-body-md">
                                            {installment.sequenceNumber}ª — {formatCurrency(installment.amount ?? 0)}
                                        </p>
                                    ))}
                                </div>
                            </div>
                        )}

                        <div className="flex gap-3 justify-end pt-4 border-t">
                            <Button type="button" variant="outline" icon={X} onClick={onClose}>Cancelar</Button>
                            <Button type="submit" variant="primary" icon={Save} disabled={isSubmitting}>
                                {isSubmitting ? 'Salvando...' : 'Salvar Alterações'}
                            </Button>
                        </div>
                    </form>
                </div>
            </div>
        </div>
    );
}
