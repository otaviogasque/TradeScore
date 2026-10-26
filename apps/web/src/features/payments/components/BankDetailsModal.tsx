'use client';

import { useEffect, useState } from 'react';
import { Landmark } from 'lucide-react';
import { toast } from 'sonner';
import { PaymentMethod } from '@/types';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { FloatingLabelInput } from '@/components/ui/FloatingLabelInput';
import { paymentMethodsService } from '@/features/payments/services/payment-methods.service';

interface BankDetailsModalProps {
    method: PaymentMethod | null;
    onClose: () => void;
    onSaved: () => void;
}

/**
 * Dados bancários de uma forma de pagamento (para onde o aluno transfere). Só o
 * líder da Cobrança altera — a API recusa os demais (PATCH /payment-methods/:id/
 * bank-details) e registra cada mudança nos Logs com o valor anterior e o novo.
 */
export function BankDetailsModal({ method, onClose, onSaved }: BankDetailsModalProps) {
    const [form, setForm] = useState({ bankName: '', bankAgency: '', bankAccount: '', pixKey: '' });
    const [isSaving, setIsSaving] = useState(false);

    useEffect(() => {
        if (method) {
            setForm({
                bankName: method.bankName ?? '',
                bankAgency: method.bankAgency ?? '',
                bankAccount: method.bankAccount ?? '',
                pixKey: method.pixKey ?? '',
            });
        }
    }, [method]);

    const handleSave = async () => {
        if (!method) return;
        setIsSaving(true);
        try {
            await paymentMethodsService.updateBankDetails(method.id, form);
            toast.success('Dados bancários atualizados. A alteração ficou registrada nos Logs.');
            onSaved();
        } catch (err) {
            toast.error(err instanceof Error && err.message ? err.message : 'Erro ao salvar os dados bancários.');
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <Modal
            isOpen={!!method}
            onClose={() => !isSaving && onClose()}
            title={`Dados bancários — ${method?.name.trim() ?? ''}`}
            size="sm"
            footer={
                <div className="flex gap-3 justify-end">
                    <Button variant="outline" onClick={onClose} disabled={isSaving}>Cancelar</Button>
                    <Button variant="primary" icon={Landmark} onClick={handleSave} loading={isSaving} disabled={isSaving}>
                        {isSaving ? 'Salvando...' : 'Salvar'}
                    </Button>
                </div>
            }
        >
            <div className="space-y-4">
                <p className="text-body-md text-text-secondary">
                    Só o líder da Cobrança altera estes dados. Cada mudança fica registrada nos Logs.
                </p>
                <FloatingLabelInput label="Banco" type="text" value={form.bankName} onChange={(e) => setForm({ ...form, bankName: e.target.value })} />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <FloatingLabelInput label="Conta do Banco" type="text" value={form.bankAccount} onChange={(e) => setForm({ ...form, bankAccount: e.target.value })} placeholder="IBAN AO06005100003432974315148" />
                    <FloatingLabelInput label="Ag. Banco" type="text" value={form.bankAgency} onChange={(e) => setForm({ ...form, bankAgency: e.target.value })} placeholder="NIB 0051000034329743151485" />
                </div>
                <FloatingLabelInput label="Chave PIX do Banco" type="text" value={form.pixKey} onChange={(e) => setForm({ ...form, pixKey: e.target.value })} />
            </div>
        </Modal>
    );
}
