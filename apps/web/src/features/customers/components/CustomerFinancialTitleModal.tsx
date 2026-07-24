'use client';

import { useState, useEffect } from 'react';
import { Receipt, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { FloatingLabelInput, FloatingLabelCombobox } from '@/components/ui/FloatingLabelInput';
import { FloatingLabelCurrencyInput } from '@/components/ui/CurrencyInput';
import { CreateFinancialTitlePayload } from '@/features/customers/services/financial-titles.service';

// Descrições padronizadas mais comuns — o campo aceita selecionar uma destas
// ou digitar livremente (combobox).
const DESCRIPTION_OPTIONS = [
    'Mensalidade em aberto',
    'Material didático',
    'Taxa de matrícula',
    'Rematrícula',
    'Parcela de curso',
    'Multa contratual',
    'Certificação',
];

// Limites de sanidade (frontend) — evitam estourar o valor total da dívida e o
// erro genérico do banco. 100.000 × 999 ≈ 99,9 mi, dentro do Decimal(12,2).
const MAX_INSTALLMENT_AMOUNT = 100_000;
const MAX_INSTALLMENTS = 999;

interface CustomerFinancialTitleModalProps {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: (payload: Omit<CreateFinancialTitlePayload, 'customerId'>) => Promise<boolean>;
}

function addMonths(dateStr: string, months: number): string {
    const date = new Date(`${dateStr}T00:00:00`);
    date.setMonth(date.getMonth() + months);
    return date.toISOString().slice(0, 10);
}

export function CustomerFinancialTitleModal({ isOpen, onClose, onConfirm }: CustomerFinancialTitleModalProps) {
    const [description, setDescription] = useState('');
    const [installmentAmount, setInstallmentAmount] = useState('');
    const [totalInstallments, setTotalInstallments] = useState('1');
    const [firstDueDate, setFirstDueDate] = useState('');
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [isSubmitting, setIsSubmitting] = useState(false);

    useEffect(() => {
        if (!isOpen) {
            setDescription('');
            setInstallmentAmount('');
            setTotalInstallments('1');
            setFirstDueDate('');
            setErrors({});
            setIsSubmitting(false);
        }
    }, [isOpen]);

    if (!isOpen) return null;

    const parsedAmount = parseFloat(installmentAmount);
    const parsedInstallments = parseInt(totalInstallments, 10);
    const totalAmount = !isNaN(parsedAmount) && !isNaN(parsedInstallments) ? parsedAmount * parsedInstallments : 0;

    const validate = (): boolean => {
        const newErrors: Record<string, string> = {};
        if (isNaN(parsedAmount) || parsedAmount <= 0) newErrors.installmentAmount = 'Informe um valor válido';
        else if (parsedAmount > MAX_INSTALLMENT_AMOUNT) newErrors.installmentAmount = 'Valor máximo por parcela: R$ 100.000,00';
        if (isNaN(parsedInstallments) || parsedInstallments < 1) newErrors.totalInstallments = 'Informe ao menos 1 parcela';
        else if (parsedInstallments > MAX_INSTALLMENTS) newErrors.totalInstallments = 'Máximo de 999 parcelas';
        if (!firstDueDate) newErrors.firstDueDate = 'Informe a data de vencimento';
        setErrors(newErrors);
        return Object.keys(newErrors).length === 0;
    };

    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (isSubmitting || !validate()) return;

        setIsSubmitting(true);
        const installments = Array.from({ length: parsedInstallments }, (_, idx) => ({
            sequenceNumber: idx + 1,
            dueDate: addMonths(firstDueDate, idx),
            amount: parsedAmount,
        }));

        const success = await onConfirm({
            description: description || undefined,
            totalInstallments: parsedInstallments,
            totalAmount,
            installments,
        });
        setIsSubmitting(false);
        if (success) onClose();
    };

    return (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
            <div className="bg-white rounded-lg shadow-xl max-w-lg w-full max-h-[90vh] overflow-y-auto">
                <div className="p-6">
                    <div className="flex items-center justify-between mb-6">
                        <h2 className="text-gray-900">Nova Dívida</h2>
                        <button onClick={onClose} className="p-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors" title="Fechar">
                            <X className="w-5 h-5" />
                        </button>
                    </div>

                    <form onSubmit={handleSubmit} className="space-y-4">
                        <FloatingLabelCombobox
                            label="Descrição"
                            value={description}
                            onChange={setDescription}
                            options={DESCRIPTION_OPTIONS}
                        />

                        <div className="grid grid-cols-2 gap-4">
                            <FloatingLabelCurrencyInput
                                label="Valor da Parcela"
                                value={installmentAmount}
                                onChange={(v) => { setInstallmentAmount(v); setErrors(prev => { const n = { ...prev }; delete n.installmentAmount; return n; }); }}
                                required
                                max={MAX_INSTALLMENT_AMOUNT}
                                error={errors.installmentAmount}
                            />
                            <FloatingLabelInput
                                label="Número de Parcelas"
                                type="number"
                                min="1"
                                max={String(MAX_INSTALLMENTS)}
                                step="1"
                                value={totalInstallments}
                                onChange={(e) => {
                                    // Limita a 999 parcelas — sem isso o valor total da dívida
                                    // podia crescer indefinidamente (ver report do QA).
                                    const digits = e.target.value.replace(/\D/g, '').slice(0, 3);
                                    if (!digits) { setTotalInstallments(''); return; }
                                    setTotalInstallments(String(Math.min(MAX_INSTALLMENTS, parseInt(digits, 10))));
                                }}
                                required
                                error={errors.totalInstallments}
                            />
                        </div>

                        <FloatingLabelInput
                            label="Vencimento da 1ª Parcela"
                            type="date"
                            value={firstDueDate}
                            onChange={(e) => setFirstDueDate(e.target.value)}
                            required
                            error={errors.firstDueDate}
                        />

                        {totalAmount > 0 && (
                            <p className="text-gray-500 text-sm">
                                Valor total da dívida: <span className="text-gray-900">{totalAmount.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</span>
                            </p>
                        )}

                        <div className="flex gap-3 justify-end pt-4 border-t">
                            <Button type="button" variant="outline" icon={X} onClick={onClose}>Cancelar</Button>
                            <Button type="submit" variant="primary" icon={Receipt} disabled={isSubmitting}>
                                {isSubmitting ? 'Salvando...' : 'Criar Dívida'}
                            </Button>
                        </div>
                    </form>
                </div>
            </div>
        </div>
    );
}
