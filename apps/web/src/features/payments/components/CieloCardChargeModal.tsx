'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { CreditCard, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { FloatingLabelInput, FloatingLabelSelect } from '@/components/ui/FloatingLabelInput';
import { billingService } from '../services/billing.service';
import { CIELO_CARD_BRANDS, Charge, CieloCardBrand } from '../types/charge.types';

interface FormState {
    amount: string;
    installments: string;
    description: string;
    cardNumber: string;
    cardHolder: string;
    cardExpiration: string;
    cardCvv: string;
    cardBrand: CieloCardBrand;
}

const DEFAULT_FORM: FormState = {
    amount: '',
    installments: '1',
    description: '',
    cardNumber: '',
    cardHolder: '',
    cardExpiration: '',
    cardCvv: '',
    cardBrand: 'Visa',
};

interface CieloCardChargeModalProps {
    isOpen: boolean;
    negotiationId: string;
    onClose: () => void;
    onCreated: (charge: Charge) => void;
}

// Caminho paralelo e explícito à Asaas (POST /billing/charges/cielo/card) — o
// operador entra com os dados do cartão diretamente aqui, que são enviados só
// para a Cielo; o TradeScore nunca armazena esses dados.
export function CieloCardChargeModal({ isOpen, negotiationId, onClose, onCreated }: CieloCardChargeModalProps) {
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
        const installments = Number(formData.installments) || 1;

        setIsSubmitting(true);
        try {
            const charge = await billingService.createCieloCardCharge({
                negotiationId,
                amount,
                installments,
                description: formData.description || undefined,
                card: {
                    number: formData.cardNumber.replace(/\s/g, ''),
                    holder: formData.cardHolder,
                    expirationDate: formData.cardExpiration,
                    securityCode: formData.cardCvv,
                    brand: formData.cardBrand,
                },
            });
            toast.success('Cobrança enviada à Cielo.');
            onCreated({ ...charge, negotiationId });
            handleClose();
        } catch {
            toast.error('Erro ao criar cobrança na Cielo. Verifique os dados do cartão.');
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div
            className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50"
            onMouseDown={(e) => { if (e.target === e.currentTarget) handleClose(); }}
        >
            <div className="bg-white rounded-lg shadow-xl max-w-lg w-full max-h-[90vh] overflow-y-auto">
                <div className="p-6">
                    <h2 className="text-gray-900 mb-1">Cobrar com Cielo</h2>
                    <p className="text-gray-500 text-sm mb-6">
                        Os dados do cartão são enviados diretamente à Cielo — o TradeScore não os armazena.
                    </p>

                    <form onSubmit={handleSubmit} className="space-y-4">
                        <div className="grid grid-cols-2 gap-4">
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
                                label="Parcelas"
                                type="number"
                                min="1"
                                max="12"
                                value={formData.installments}
                                onChange={(e) => setFormData({ ...formData, installments: e.target.value })}
                                required
                            />
                        </div>

                        <FloatingLabelInput
                            label="Descrição (opcional)"
                            type="text"
                            value={formData.description}
                            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                        />

                        <div className="border-t pt-4 space-y-4">
                            <p className="text-gray-700 text-sm">Dados do cartão</p>

                            <FloatingLabelInput
                                label="Número do cartão"
                                type="text"
                                value={formData.cardNumber}
                                onChange={(e) => setFormData({ ...formData, cardNumber: e.target.value })}
                                required
                            />
                            <FloatingLabelInput
                                label="Nome impresso no cartão"
                                type="text"
                                value={formData.cardHolder}
                                onChange={(e) => setFormData({ ...formData, cardHolder: e.target.value })}
                                required
                            />

                            <div className="grid grid-cols-3 gap-4">
                                <FloatingLabelInput
                                    label="Validade (MM/AAAA)"
                                    type="text"
                                    placeholder="12/2030"
                                    value={formData.cardExpiration}
                                    onChange={(e) => setFormData({ ...formData, cardExpiration: e.target.value })}
                                    required
                                />
                                <FloatingLabelInput
                                    label="CVV"
                                    type="text"
                                    value={formData.cardCvv}
                                    onChange={(e) => setFormData({ ...formData, cardCvv: e.target.value })}
                                    required
                                />
                                <FloatingLabelSelect
                                    label="Bandeira"
                                    value={formData.cardBrand}
                                    onChange={(e) => setFormData({ ...formData, cardBrand: e.target.value as CieloCardBrand })}
                                    required
                                >
                                    {CIELO_CARD_BRANDS.map((brand) => (
                                        <option key={brand} value={brand}>{brand}</option>
                                    ))}
                                </FloatingLabelSelect>
                            </div>
                        </div>

                        <div className="flex gap-3 justify-end pt-4 border-t">
                            <Button type="button" variant="outline" icon={X} onClick={handleClose}>
                                Cancelar
                            </Button>
                            <Button type="submit" variant="primary" icon={CreditCard} loading={isSubmitting}>
                                {isSubmitting ? 'Processando...' : 'Cobrar'}
                            </Button>
                        </div>
                    </form>
                </div>
            </div>
        </div>
    );
}
