'use client';

import { useState, useEffect } from 'react';
import { PaymentMethod, PaymentMethodType, PaymentMethodMethod, PaymentMethodGateway, PaymentMethodInstallmentDateRule } from '@/types';
import { Download, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { FloatingLabelInput, FloatingLabelSelect } from '@/components/ui/FloatingLabelInput';
import {
    FINANCIAL_SYSTEM_ACCOUNTS,
    FINANCIAL_SYSTEM_SUBCATEGORIES,
    FINANCIAL_SYSTEM_TYPE_PAYMENTS,
    INSTALLMENT_DATE_RULE_OPTIONS,
} from '../constants/financial-system';

export interface PaymentMethodPayload {
    name: string;
    type: PaymentMethodType;
    method: PaymentMethodMethod;
    gateway?: PaymentMethodGateway;
    enabled: boolean;
    isInstantPayment: boolean;
    maxInstallments: number;
    minInstallmentValue: number;
    exclusiveToCountry?: string;
    bankName?: string;
    bankAccount?: string;
    bankAgency?: string;
    pixKey?: string;
    externalAccount?: string;
    externalSubCategory?: string;
    externalTypePayment?: string;
    installmentDateRule?: PaymentMethodInstallmentDateRule;
}

interface FormState {
    name: string;
    type: PaymentMethodType;
    method: PaymentMethodMethod;
    gateway: PaymentMethodGateway | '';
    enabled: boolean;
    isInstantPayment: boolean;
    maxInstallments: number;
    minInstallmentValue: number;
    exclusiveToCountry: string;
    bankName: string;
    bankAccount: string;
    bankAgency: string;
    pixKey: string;
    externalAccount: string;
    externalSubCategory: string;
    externalTypePayment: string;
    installmentDateRule: PaymentMethodInstallmentDateRule | '';
}

const DEFAULT_FORM: FormState = {
    name: '',
    enabled: true,
    maxInstallments: 1,
    minInstallmentValue: 1.0,
    type: 'manual',
    method: 'transferencia_bancaria',
    gateway: '',
    isInstantPayment: false,
    exclusiveToCountry: '',
    bankName: '',
    bankAccount: '',
    bankAgency: '',
    pixKey: '',
    externalAccount: '',
    externalSubCategory: '',
    externalTypePayment: '',
    installmentDateRule: '',
};

interface PaymentMethodModalProps {
    isOpen: boolean;
    editingMethod: PaymentMethod | null;
    onClose: () => void;
    onSave: (payload: PaymentMethodPayload) => Promise<void>;
}

export function PaymentMethodModal({ isOpen, editingMethod, onClose, onSave }: PaymentMethodModalProps) {
    const [formData, setFormData] = useState<FormState>(DEFAULT_FORM);
    const [isSubmitting, setIsSubmitting] = useState(false);

    useEffect(() => {
        if (!isOpen) return;
        const next: FormState = editingMethod ? {
            name: editingMethod.name,
            enabled: editingMethod.enabled,
            maxInstallments: editingMethod.maxInstallments,
            minInstallmentValue: editingMethod.minInstallmentValue,
            type: editingMethod.type,
            method: editingMethod.method as PaymentMethodMethod,
            gateway: editingMethod.gateway ?? '',
            isInstantPayment: editingMethod.isInstantPayment,
            exclusiveToCountry: editingMethod.exclusiveToCountry || '',
            bankName: editingMethod.bankName || '',
            bankAccount: editingMethod.bankAccount || '',
            bankAgency: editingMethod.bankAgency || '',
            pixKey: editingMethod.pixKey || '',
            externalAccount: editingMethod.externalAccount || '',
            externalSubCategory: editingMethod.externalSubCategory || '',
            externalTypePayment: editingMethod.externalTypePayment || '',
            installmentDateRule: editingMethod.installmentDateRule ?? '',
        } : DEFAULT_FORM;
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setFormData(next);
    }, [isOpen, editingMethod]);

    if (!isOpen) return null;

    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (formData.method === 'cartao_credito' && !formData.gateway) {
            toast.error('Selecione um gateway para o método Cartão de Crédito.');
            return;
        }
        setIsSubmitting(true);
        try {
            await onSave({
                ...formData,
                gateway: formData.method === 'cartao_credito' && formData.gateway ? formData.gateway : undefined,
                exclusiveToCountry: formData.exclusiveToCountry || undefined,
                bankName: formData.bankName || undefined,
                bankAccount: formData.bankAccount || undefined,
                bankAgency: formData.bankAgency || undefined,
                pixKey: formData.pixKey || undefined,
                externalAccount: formData.externalAccount || undefined,
                externalSubCategory: formData.externalSubCategory || undefined,
                externalTypePayment: formData.externalTypePayment || undefined,
                installmentDateRule: formData.installmentDateRule || undefined,
            });
        } catch {
            toast.error('Erro ao salvar forma de pagamento. Tente novamente.');
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
            <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
                <div className="p-6">
                    <h2 className="text-gray-900 mb-6">
                        {editingMethod ? 'Editar forma de pagamento' : 'Criar forma de pagamento'}
                    </h2>

                    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                        <div className="grid grid-cols-2 gap-4">
                            <FloatingLabelSelect
                                label="Tipo"
                                value={formData.type}
                                onChange={(e) => setFormData({ ...formData, type: e.target.value as PaymentMethodType })}
                                required
                            >
                                <option value="manual">Manual</option>
                                <option value="automatico">Automático</option>
                            </FloatingLabelSelect>

                            <FloatingLabelSelect
                                label="Método"
                                value={formData.method}
                                onChange={(e) => setFormData({ ...formData, method: e.target.value as PaymentMethodMethod })}
                                required
                            >
                                <option value="transferencia_bancaria">Transferência Bancária</option>
                                <option value="boleto">Boleto</option>
                                <option value="cartao_credito">Cartão de Crédito</option>
                                <option value="pix">PIX</option>
                                <option value="outro">Outro</option>
                            </FloatingLabelSelect>
                        </div>

                        <FloatingLabelInput
                            label="Nome"
                            type="text"
                            value={formData.name}
                            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                            required
                        />

                        {formData.method === 'cartao_credito' && (
                            <FloatingLabelSelect
                                label="Gateway"
                                value={formData.gateway}
                                onChange={(e) => setFormData({ ...formData, gateway: e.target.value as PaymentMethodGateway })}
                                required
                            >
                                <option value="" disabled hidden></option>
                                <option value="ASAAS">Asaas (cobrança direta)</option>
                                <option value="CIELO">Cielo (cliente preenche o cartão pelo link)</option>
                                <option value="PAYPAL">PayPal (redirecionamento hospedado)</option>
                            </FloatingLabelSelect>
                        )}

                        <div className="grid grid-cols-2 gap-4">
                            <FloatingLabelInput
                                label="Máx. de Parcelas"
                                type="number"
                                value={formData.maxInstallments}
                                onChange={(e) => setFormData({ ...formData, maxInstallments: Math.min(360, Math.max(1, parseInt(e.target.value) || 1)) })}
                                required
                            />
                            <FloatingLabelInput
                                label="Valor Mínimo de Parcela"
                                type="number"
                                value={formData.minInstallmentValue}
                                onChange={(e) => setFormData({ ...formData, minInstallmentValue: Math.min(100_000, Math.max(0, parseFloat(e.target.value) || 0)) })}
                                required
                            />
                        </div>

                        <div className="space-y-3">
                            <label className="flex items-center gap-3 cursor-pointer">
                                <div className="relative">
                                    <input
                                        type="checkbox"
                                        checked={formData.enabled}
                                        onChange={(e) => setFormData({ ...formData, enabled: e.target.checked })}
                                        className="sr-only peer"
                                    />
                                    <div className="w-11 h-6 bg-gray-300 peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-blue-500 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#0066ff]"></div>
                                </div>
                                <span className="text-gray-700 text-sm">Habilitado?</span>
                            </label>

                            <label className="flex items-center gap-3 cursor-pointer">
                                <div className="relative">
                                    <input
                                        type="checkbox"
                                        checked={formData.isInstantPayment}
                                        onChange={(e) => setFormData({ ...formData, isInstantPayment: e.target.checked })}
                                        className="sr-only peer"
                                    />
                                    <div className="w-11 h-6 bg-gray-300 peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-blue-500 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#0066ff]"></div>
                                </div>
                                <span className="text-gray-700 text-sm">À vista?</span>
                            </label>
                        </div>

                        <FloatingLabelSelect
                            label="Exclusivo para este País"
                            value={formData.exclusiveToCountry}
                            onChange={(e) => setFormData({ ...formData, exclusiveToCountry: e.target.value })}
                        >
                            <option value="" disabled hidden></option>
                            <option value="Angola">Angola</option>
                            <option value="Brasil">Brasil</option>
                            <option value="Portugal">Portugal</option>
                            <option value="Moçambique">Moçambique</option>
                        </FloatingLabelSelect>

                        <div className="pt-2 border-t">
                            <p className="text-[#808080] text-[10px] font-normal uppercase tracking-wide mb-3">Dados Sistema Financeiro</p>
                        </div>

                        <FloatingLabelSelect
                            label="Conta do Sistema Financeiro"
                            value={formData.externalAccount}
                            onChange={(e) => setFormData({ ...formData, externalAccount: e.target.value })}
                        >
                            <option value="" disabled hidden></option>
                            {FINANCIAL_SYSTEM_ACCOUNTS.map((account) => (
                                <option key={account} value={account}>{account}</option>
                            ))}
                        </FloatingLabelSelect>

                        <FloatingLabelSelect
                            label="Subcategoria do Sistema Financeiro"
                            value={formData.externalSubCategory}
                            onChange={(e) => setFormData({ ...formData, externalSubCategory: e.target.value })}
                        >
                            <option value="" disabled hidden></option>
                            {FINANCIAL_SYSTEM_SUBCATEGORIES.map((subCategory) => (
                                <option key={subCategory} value={subCategory}>{subCategory}</option>
                            ))}
                        </FloatingLabelSelect>

                        <FloatingLabelSelect
                            label="Tipo de Pagamento do Sistema Financeiro"
                            value={formData.externalTypePayment}
                            onChange={(e) => setFormData({ ...formData, externalTypePayment: e.target.value })}
                        >
                            <option value="" disabled hidden></option>
                            {FINANCIAL_SYSTEM_TYPE_PAYMENTS.map((typePayment) => (
                                <option key={typePayment} value={typePayment}>{typePayment}</option>
                            ))}
                        </FloatingLabelSelect>

                        <FloatingLabelSelect
                            label="Regra de Data das Parcelas"
                            value={formData.installmentDateRule}
                            onChange={(e) => setFormData({ ...formData, installmentDateRule: e.target.value as PaymentMethodInstallmentDateRule })}
                        >
                            <option value="" disabled hidden></option>
                            {INSTALLMENT_DATE_RULE_OPTIONS.map((option) => (
                                <option key={option.value} value={option.value}>{option.label}</option>
                            ))}
                        </FloatingLabelSelect>

                        <div className="pt-2 border-t">
                            <p className="text-[#808080] text-[10px] font-normal uppercase tracking-wide mb-3">Dados Bancários</p>
                        </div>

                        <FloatingLabelInput
                            label="Banco"
                            type="text"
                            value={formData.bankName}
                            onChange={(e) => setFormData({ ...formData, bankName: e.target.value })}
                        />

                        <div className="grid grid-cols-2 gap-4">
                            <FloatingLabelInput
                                label="Conta do Banco"
                                type="text"
                                value={formData.bankAccount}
                                onChange={(e) => setFormData({ ...formData, bankAccount: e.target.value })}
                                placeholder="IBAN AO06005100003432974315148"
                            />
                            <FloatingLabelInput
                                label="Ag. Banco"
                                type="text"
                                value={formData.bankAgency}
                                onChange={(e) => setFormData({ ...formData, bankAgency: e.target.value })}
                                placeholder="NIB 0051000034329743151485"
                            />
                        </div>

                        <FloatingLabelInput
                            label="Chave PIX do Banco"
                            type="text"
                            value={formData.pixKey}
                            onChange={(e) => setFormData({ ...formData, pixKey: e.target.value })}
                        />

                        <div className="flex gap-3 justify-end pt-4 border-t">
                            <Button type="button" variant="outline" icon={X} onClick={onClose}>
                                Cancelar
                            </Button>
                            <Button type="submit" variant="primary" icon={Download} disabled={isSubmitting}>
                                {isSubmitting ? 'Salvando...' : 'Salvar'}
                            </Button>
                        </div>
                    </form>
                </div>
            </div>
        </div>
    );
}
