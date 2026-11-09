'use client';

import { useState, useEffect } from 'react';
import { Receipt, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { FloatingLabelInput } from '@/components/ui/FloatingLabelInput';
import { DatePicker } from '@/components/ui/DatePicker';
import { FloatingLabelCurrencyInput } from '@/components/ui/CurrencyInput';
import { CreateFinancialTitlePayload } from '@/features/customers/services/financial-titles.service';

// Limites de sanidade (frontend) — evitam estourar o valor total da dívida e o
// erro genérico do banco. 100.000 × 999 ≈ 99,9 mi, dentro do Decimal(12,2).
const MAX_INSTALLMENT_AMOUNT = 100_000;
const MAX_INSTALLMENTS = 999;

// "total": o operador digita o valor total e o sistema divide nas parcelas.
// "installment": o operador digita o valor de cada parcela (modo original).
type AmountMode = 'total' | 'installment';

interface CustomerFinancialTitleModalProps {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: (payload: Omit<CreateFinancialTitlePayload, 'customerId'>) => Promise<boolean>;
}

// Conta feita inteira em UTC: montar no fuso local e ler com toISOString só dava
// a data certa em fusos atrás de UTC (Brasil). À frente de UTC, a meia-noite
// local é o dia anterior em UTC e o vencimento era gravado um dia antes.
function addMonths(dateStr: string, months: number): string {
    const date = new Date(`${dateStr}T00:00:00Z`);
    date.setUTCMonth(date.getUTCMonth() + months);
    return date.toISOString().slice(0, 10);
}

// Divide o total em centavos para a soma bater exatamente com o total (o backend
// rejeita divergência acima de 1 centavo). A sobra da divisão vai na 1ª parcela.
function splitTotal(total: number, count: number): number[] {
    const totalCents = Math.round(total * 100);
    const baseCents = Math.floor(totalCents / count);
    const remainderCents = totalCents - baseCents * count;
    return Array.from({ length: count }, (_, idx) => (idx === 0 ? baseCents + remainderCents : baseCents) / 100);
}

const formatBRL = (value: number) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export function CustomerFinancialTitleModal({ isOpen, onClose, onConfirm }: CustomerFinancialTitleModalProps) {
    const [description, setDescription] = useState('');
    const [amountMode, setAmountMode] = useState<AmountMode>('total');
    const [totalAmountInput, setTotalAmountInput] = useState('');
    const [installmentAmount, setInstallmentAmount] = useState('');
    const [totalInstallments, setTotalInstallments] = useState('1');
    const [firstDueDate, setFirstDueDate] = useState('');
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [isSubmitting, setIsSubmitting] = useState(false);

    useEffect(() => {
        if (!isOpen) {
            setDescription('');
            setAmountMode('total');
            setTotalAmountInput('');
            setInstallmentAmount('');
            setTotalInstallments('1');
            setFirstDueDate('');
            setErrors({});
            setIsSubmitting(false);
        }
    }, [isOpen]);

    if (!isOpen) return null;

    const parsedInstallments = parseInt(totalInstallments, 10);
    const hasValidCount = !isNaN(parsedInstallments) && parsedInstallments >= 1;

    const parsedAmount = parseFloat(installmentAmount);
    const parsedTotal = parseFloat(totalAmountInput);

    // Valores de cada parcela conforme o modo escolhido.
    const installmentAmounts: number[] = amountMode === 'total'
        ? (!isNaN(parsedTotal) && parsedTotal > 0 && hasValidCount ? splitTotal(parsedTotal, parsedInstallments) : [])
        : (!isNaN(parsedAmount) && hasValidCount ? Array.from({ length: parsedInstallments }, () => parsedAmount) : []);

    const totalAmount = amountMode === 'total'
        ? (installmentAmounts.length ? parsedTotal : 0)
        : (!isNaN(parsedAmount) && !isNaN(parsedInstallments) ? parsedAmount * parsedInstallments : 0);

    const clearError = (field: string) => setErrors(prev => { const n = { ...prev }; delete n[field]; return n; });

    const handleModeChange = (mode: AmountMode) => {
        if (mode === amountMode) return;
        setAmountMode(mode);
        setErrors(prev => { const n = { ...prev }; delete n.installmentAmount; delete n.totalAmount; return n; });
    };

    const validate = (): boolean => {
        const newErrors: Record<string, string> = {};
        if (amountMode === 'total') {
            if (isNaN(parsedTotal) || parsedTotal <= 0) newErrors.totalAmount = 'Informe um valor válido';
            else if (hasValidCount && Math.round(parsedTotal * 100) < parsedInstallments) newErrors.totalAmount = 'Valor muito baixo para essa quantidade de parcelas';
            else if (installmentAmounts.some(a => a > MAX_INSTALLMENT_AMOUNT)) newErrors.totalAmount = 'Cada parcela pode ter no máximo R$ 100.000,00 — aumente o número de parcelas';
        } else {
            if (isNaN(parsedAmount) || parsedAmount <= 0) newErrors.installmentAmount = 'Informe um valor válido';
            else if (parsedAmount > MAX_INSTALLMENT_AMOUNT) newErrors.installmentAmount = 'Valor máximo por parcela: R$ 100.000,00';
        }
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
        const installments = installmentAmounts.map((amount, idx) => ({
            sequenceNumber: idx + 1,
            dueDate: addMonths(firstDueDate, idx),
            amount,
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
            <div className="bg-white rounded-sm shadow-xl max-w-lg w-full max-h-[90vh] overflow-y-auto">
                <div className="p-6">
                    <div className="flex items-center justify-between mb-6">
                        <h2 className="text-text-primary">Nova Dívida</h2>
                        <button onClick={onClose} className="p-2 text-text-secondary hover:bg-light-200 rounded-sm transition-colors" title="Fechar">
                            <X className="w-5 h-5" />
                        </button>
                    </div>

                    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                        <FloatingLabelInput
                            label="Descrição"
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                        />

                        <div>
                            <p className="text-body-md text-text-secondary mb-2">Como deseja informar o valor?</p>
                            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Como deseja informar o valor">
                                <Button
                                    type="button"
                                    size="sm"
                                    role="radio"
                                    aria-checked={amountMode === 'total'}
                                    variant={amountMode === 'total' ? 'primary' : 'outline'}
                                    onClick={() => handleModeChange('total')}
                                >
                                    Valor total da dívida
                                </Button>
                                <Button
                                    type="button"
                                    size="sm"
                                    role="radio"
                                    aria-checked={amountMode === 'installment'}
                                    variant={amountMode === 'installment' ? 'primary' : 'outline'}
                                    onClick={() => handleModeChange('installment')}
                                >
                                    Valor de cada parcela
                                </Button>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            {amountMode === 'total' ? (
                                <FloatingLabelCurrencyInput
                                    label="Valor Total da Dívida"
                                    value={totalAmountInput}
                                    onChange={(v) => { setTotalAmountInput(v); clearError('totalAmount'); }}
                                    required
                                    max={MAX_INSTALLMENT_AMOUNT * MAX_INSTALLMENTS}
                                    error={errors.totalAmount}
                                />
                            ) : (
                                <FloatingLabelCurrencyInput
                                    label="Valor da Parcela"
                                    value={installmentAmount}
                                    onChange={(v) => { setInstallmentAmount(v); clearError('installmentAmount'); }}
                                    required
                                    max={MAX_INSTALLMENT_AMOUNT}
                                    error={errors.installmentAmount}
                                />
                            )}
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
                                    clearError('totalInstallments');
                                    clearError('totalAmount');
                                }}
                                required
                                error={errors.totalInstallments}
                            />
                        </div>

                        <DatePicker
                            label="Vencimento da 1ª Parcela"
                            value={firstDueDate}
                            onChange={(date) => setFirstDueDate(date)}
                            required
                            error={errors.firstDueDate}
                        />

                        {amountMode === 'installment' && totalAmount > 0 && (
                            <p className="text-text-secondary text-body-md">
                                Valor total da dívida: <span className="text-text-primary">{formatBRL(totalAmount)}</span>
                            </p>
                        )}

                        {amountMode === 'total' && installmentAmounts.length > 0 && installmentAmounts[installmentAmounts.length - 1] > 0 && (
                            <p className="text-text-secondary text-body-md">
                                {installmentAmounts.length === 1 ? (
                                    <>Parcela única de <span className="text-text-primary">{formatBRL(installmentAmounts[0])}</span></>
                                ) : installmentAmounts[0] === installmentAmounts[1] ? (
                                    <>{installmentAmounts.length}x de <span className="text-text-primary">{formatBRL(installmentAmounts[0])}</span></>
                                ) : (
                                    <>
                                        1ª parcela de <span className="text-text-primary">{formatBRL(installmentAmounts[0])}</span>
                                        {' '}+ {installmentAmounts.length - 1}x de <span className="text-text-primary">{formatBRL(installmentAmounts[1])}</span>
                                    </>
                                )}
                                {' '}— total <span className="text-text-primary">{formatBRL(totalAmount)}</span>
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
