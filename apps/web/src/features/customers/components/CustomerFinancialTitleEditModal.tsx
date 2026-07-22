'use client';

import { useState, useEffect } from 'react';
import { Save, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { FloatingLabelInput } from '@/components/ui/FloatingLabelInput';
import { FinancialTitle } from '@/features/customers/types/customer.types';
import { formatCurrency } from '@/lib/utils/formatters';
import { UpdateFinancialTitlePayload } from '@/features/customers/services/financial-titles.service';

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
    };

    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (isSubmitting) return;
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
            <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
                <div className="p-6">
                    <div className="flex items-center justify-between mb-6">
                        <h2 className="text-gray-900">Editar Dívida</h2>
                        <button onClick={onClose} className="p-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors" title="Fechar">
                            <X className="w-5 h-5" />
                        </button>
                    </div>

                    <form onSubmit={handleSubmit} className="space-y-4">
                        <FloatingLabelInput
                            label="Descrição"
                            type="text"
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                        />

                        <div>
                            <p className="text-gray-500 text-xs mb-2 uppercase tracking-wide">Parcelas</p>
                            <div className="space-y-3">
                                {editableInstallments.map(installment => (
                                    <div key={installment.id} className="grid grid-cols-[2rem_1fr_1fr] gap-3 items-center">
                                        <span className="text-gray-500 text-sm">{installment.sequenceNumber}ª</span>
                                        <FloatingLabelInput
                                            label="Vencimento"
                                            type="date"
                                            value={installment.dueDate}
                                            onChange={(e) => updateInstallment(installment.id, 'dueDate', e.target.value)}
                                            required
                                        />
                                        <FloatingLabelInput
                                            label="Valor"
                                            type="number"
                                            step="0.01"
                                            min="0"
                                            value={installment.amount}
                                            onChange={(e) => updateInstallment(installment.id, 'amount', e.target.value)}
                                            required
                                        />
                                    </div>
                                ))}
                                {editableInstallments.length === 0 && (
                                    <p className="text-gray-400 text-sm">Nenhuma parcela editável — todas já foram pagas.</p>
                                )}
                            </div>
                        </div>

                        {paidInstallments.length > 0 && (
                            <div>
                                <p className="text-gray-500 text-xs mb-2 uppercase tracking-wide">Parcelas já pagas (não editáveis)</p>
                                <div className="space-y-1">
                                    {paidInstallments.map(installment => (
                                        <p key={installment.sequenceNumber} className="text-gray-400 text-sm">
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
