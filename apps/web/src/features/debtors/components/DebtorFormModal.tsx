'use client';

import { useState } from 'react';
import { Debtor, DebtorStatus } from '@/features/debtors/types/debtor.types';
import { User } from '@/features/users/types/user.types';
import { debtorsService } from '@/features/debtors/services/debtors.service';
import { auditService } from '@/features/audit/services/audit.service';
import { validateDebtorForm, DebtorFormErrors } from '@/features/debtors/schemas/debtor-schema';
import { toast } from 'sonner';
import { Download, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { FloatingLabelInput, FloatingLabelSelect } from '@/components/ui/FloatingLabelInput';
import { FloatingLabelCurrencyInput } from '@/components/ui/CurrencyInput';

const PRODUCTS = ['Tribo', 'Aldeia', 'Upgrade'];
const PAYMENT_METHODS = ['Asaas', 'Boleto', 'Cartão de Crédito', 'PayPal', 'CC Recorrente', 'Meios Alternativos', 'Outros'];
const TAGS = ['A pagar', 'Recente', 'Blacklist'];
const COUNTRIES = ['Brasil', 'Portugal', 'Angola', 'Moçambique', 'Cabo Verde'];

interface DebtorFormModalProps {
    editingDebtor: Debtor | null;
    sellers: User[];
    editingFromDetail?: boolean;
    onClose: () => void;
    onSuccess: () => void;
    onBackToDetail?: () => void;
}

const toDateInput = (value?: string | null) => {
    if (!value) return '';
    return value.split('T')[0];
};

function initFormData(debtor: Debtor | null) {
    if (!debtor) {
        return {
            name: '', cpfCnpj: '', email: '', phone: '',
            address: '', city: '', state: '', zipCode: '',
            debtAmount: '', debtDate: '', status: 'ativo' as DebtorStatus,
            product: '', tag: '', country: '', seller: '', profession: '', notes: '',
            originalPurchaseAmount: '', purchaseDate: '', paymentMethod: '',
            originalInstallments: '', installmentAmount: '', defaultStartDate: '',
            paidInstallments: '', accruedInterest: '', penalties: '',
        };
    }
    return {
        name: debtor.name,
        cpfCnpj: debtor.cpfCnpj,
        email: debtor.email,
        phone: debtor.phone,
        address: debtor.address,
        city: debtor.city,
        state: debtor.state,
        zipCode: debtor.zipCode,
        debtAmount: debtor.debtAmount.toString(),
        debtDate: toDateInput(debtor.debtDate),
        status: debtor.status,
        product: debtor.product || '',
        tag: debtor.tag || '',
        country: debtor.country || '',
        seller: debtor.seller || '',
        profession: debtor.profession || '',
        notes: debtor.notes || '',
        originalPurchaseAmount: debtor.originalPurchaseAmount ? debtor.originalPurchaseAmount.toString() : '',
        purchaseDate: toDateInput(debtor.purchaseDate),
        paymentMethod: debtor.paymentMethod || '',
        originalInstallments: debtor.originalInstallments ? debtor.originalInstallments.toString() : '',
        installmentAmount: debtor.installmentAmount ? debtor.installmentAmount.toString() : '',
        defaultStartDate: toDateInput(debtor.defaultStartDate),
        paidInstallments: debtor.paidInstallments ? debtor.paidInstallments.toString() : '',
        accruedInterest: debtor.accruedInterest ? debtor.accruedInterest.toString() : '',
        penalties: debtor.penalties ? debtor.penalties.toString() : '',
    };
}

export function DebtorFormModal({
    editingDebtor,
    sellers,
    editingFromDetail = false,
    onClose,
    onSuccess,
    onBackToDetail,
}: DebtorFormModalProps) {
    const [formData, setFormData] = useState(initFormData(editingDebtor));
    const [formErrors, setFormErrors] = useState<DebtorFormErrors>({});

    const setField = <K extends keyof typeof formData>(key: K, value: typeof formData[K]) => {
        setFormData(prev => ({ ...prev, [key]: value }));
        setFormErrors(prev => ({ ...prev, [key]: undefined }));
    };

    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();

        const errors = validateDebtorForm(formData as Record<string, string>);
        if (Object.keys(errors).length > 0) {
            setFormErrors(errors);
            return;
        }
        setFormErrors({});

        const payload = {
            name: formData.name,
            cpfCnpj: formData.cpfCnpj,
            email: formData.email || undefined,
            phone: formData.phone || undefined,
            address: formData.address || undefined,
            city: formData.city || undefined,
            state: formData.state || undefined,
            zipCode: formData.zipCode || undefined,
            status: formData.status,
            debtAmount: formData.debtAmount ? parseFloat(formData.debtAmount) : undefined,
            debtDate: formData.debtDate || undefined,
            product: formData.product || undefined,
            tag: formData.tag || undefined,
            country: formData.country || undefined,
            seller: formData.seller || undefined,
            profession: formData.profession || undefined,
            notes: formData.notes || undefined,
            originalPurchaseAmount: formData.originalPurchaseAmount ? parseFloat(formData.originalPurchaseAmount) : undefined,
            purchaseDate: formData.purchaseDate || undefined,
            paymentMethod: formData.paymentMethod || undefined,
            originalInstallments: formData.originalInstallments ? parseInt(formData.originalInstallments) : undefined,
            installmentAmount: formData.installmentAmount ? parseFloat(formData.installmentAmount) : undefined,
            defaultStartDate: formData.defaultStartDate || undefined,
            paidInstallments: formData.paidInstallments ? parseInt(formData.paidInstallments) : undefined,
            accruedInterest: formData.accruedInterest ? parseFloat(formData.accruedInterest) : undefined,
            penalties: formData.penalties ? parseFloat(formData.penalties) : undefined,
        };

        try {
            if (editingDebtor) {
                await debtorsService.update(editingDebtor.id, payload);
                auditService.create({
                    action: 'Editar',
                    module: 'inadimplentes',
                    entityId: editingDebtor.id,
                    details: `Editado inadimplente: ${formData.name}`,
                });
                toast.success(`Inadimplente ${formData.name} atualizado com sucesso`);
            } else {
                const newDebtor = await debtorsService.create(payload);
                auditService.create({
                    action: 'Criar',
                    module: 'inadimplentes',
                    entityId: newDebtor.id,
                    details: `Criado novo inadimplente: ${newDebtor.name}`,
                });
                toast.success(`Inadimplente ${newDebtor.name} criado com sucesso`);
            }
        } catch (err: any) {
            const msg = err?.message || 'Erro ao salvar inadimplente';
            try {
                const parsed = JSON.parse(msg);
                toast.error(parsed.message ?? msg);
            } catch {
                toast.error(msg);
            }
            return;
        }

        onSuccess();
    };

    const handleCancel = () => {
        if (editingFromDetail && editingDebtor && onBackToDetail) {
            onBackToDetail();
        } else {
            onClose();
        }
    };

    return (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
            <div className="bg-white rounded-lg shadow-xl max-w-5xl w-full max-h-[90vh] overflow-y-auto">
                <div className="p-6">
                    <h2 className="text-gray-900 mb-6">
                        {editingDebtor ? 'Editar inadimplente' : 'Criar inadimplente'}
                    </h2>

                    <form onSubmit={handleSubmit} className="space-y-6">
                        {/* Seção 1: Informações da Dívida */}
                        <div>
                            <h3 className="text-gray-700 mb-4">Informações da Dívida</h3>
                            <div className="grid grid-cols-3 gap-4">
                                <FloatingLabelInput
                                    label="Data da Dívida"
                                    type="date"
                                    value={formData.debtDate}
                                    onChange={(e) => setField('debtDate', e.target.value)}
                                    required
                                    disabled={!!editingDebtor}
                                    error={formErrors.debtDate}
                                />
                                <FloatingLabelCurrencyInput
                                    label="Valor da Dívida"
                                    value={formData.debtAmount}
                                    onChange={(value) => setField('debtAmount', value)}
                                    required
                                    disabled={!!editingDebtor}
                                    error={formErrors.debtAmount}
                                />
                                <FloatingLabelSelect
                                    label="Produto"
                                    value={formData.product}
                                    onChange={(e) => setField('product', e.target.value)}
                                    disabled={!!editingDebtor}
                                >
                                    <option value=""></option>
                                    {PRODUCTS.map(p => <option key={p} value={p}>{p}</option>)}
                                </FloatingLabelSelect>
                            </div>
                            <div className="grid grid-cols-3 gap-4 mt-4">
                                <FloatingLabelSelect
                                    label="Etiqueta"
                                    value={formData.tag}
                                    onChange={(e) => setField('tag', e.target.value)}
                                    disabled={!!editingDebtor}
                                >
                                    <option value=""></option>
                                    {TAGS.map(t => <option key={t} value={t}>{t}</option>)}
                                </FloatingLabelSelect>
                                <FloatingLabelSelect
                                    label="Status"
                                    value={formData.status}
                                    onChange={(e) => setField('status', e.target.value as DebtorStatus)}
                                    required
                                    disabled={!!editingDebtor}
                                >
                                    <option value=""></option>
                                    <option value="ativo">Inadimplente</option>
                                    <option value="em_negociacao">Em Negociação</option>
                                    <option value="acordado">Parcialmente Pago</option>
                                    <option value="quitado">Adimplente</option>
                                    <option value="inativo">Inativo</option>
                                </FloatingLabelSelect>
                                <FloatingLabelSelect
                                    label="Vendedor"
                                    value={formData.seller}
                                    onChange={(e) => setField('seller', e.target.value)}
                                    disabled={!!editingDebtor}
                                >
                                    <option value=""></option>
                                    {sellers.map(s => <option key={s.id} value={s.name}>{s.name}</option>)}
                                </FloatingLabelSelect>
                            </div>
                        </div>

                        {/* Seção 2: Dados do Aluno */}
                        <div>
                            <h3 className="text-gray-700 mb-4">Dados do Aluno</h3>
                            <div className="grid grid-cols-2 gap-4">
                                <FloatingLabelInput
                                    label="Nome Completo"
                                    type="text"
                                    value={formData.name}
                                    onChange={(e) => setField('name', e.target.value)}
                                    required
                                    error={formErrors.name}
                                />
                                <FloatingLabelInput
                                    label="E-mail"
                                    type="email"
                                    value={formData.email}
                                    onChange={(e) => setField('email', e.target.value)}
                                    required
                                    error={formErrors.email}
                                />
                            </div>
                            <div className="grid grid-cols-2 gap-4 mt-4">
                                <FloatingLabelInput
                                    label="CPF/CNPJ"
                                    type="text"
                                    value={formData.cpfCnpj}
                                    onChange={(e) => setField('cpfCnpj', e.target.value)}
                                    required
                                    disabled={!!editingDebtor}
                                    error={formErrors.cpfCnpj}
                                />
                                <FloatingLabelInput
                                    label="Telefone"
                                    type="tel"
                                    value={formData.phone}
                                    onChange={(e) => setField('phone', e.target.value)}
                                    required
                                    error={formErrors.phone}
                                />
                            </div>
                            <div className="grid grid-cols-1 gap-4 mt-4">
                                <FloatingLabelInput
                                    label="Profissão"
                                    type="text"
                                    value={formData.profession}
                                    onChange={(e) => setField('profession', e.target.value)}
                                />
                            </div>
                        </div>

                        {/* Seção 3: Endereço */}
                        <div>
                            <h3 className="text-gray-700 mb-4">Endereço</h3>
                            <div className="grid grid-cols-1 gap-4">
                                <FloatingLabelInput
                                    label="Endereço"
                                    type="text"
                                    value={formData.address}
                                    onChange={(e) => setField('address', e.target.value)}
                                    required
                                    error={formErrors.address}
                                />
                            </div>
                            <div className="grid grid-cols-3 gap-4 mt-4">
                                <FloatingLabelInput
                                    label="Cidade"
                                    type="text"
                                    value={formData.city}
                                    onChange={(e) => setField('city', e.target.value)}
                                    required
                                    error={formErrors.city}
                                />
                                <FloatingLabelInput
                                    label="Estado"
                                    type="text"
                                    value={formData.state}
                                    onChange={(e) => setField('state', e.target.value)}
                                    required
                                    error={formErrors.state}
                                />
                                <FloatingLabelInput
                                    label="CEP"
                                    type="text"
                                    value={formData.zipCode}
                                    onChange={(e) => setField('zipCode', e.target.value)}
                                    required
                                    error={formErrors.zipCode}
                                />
                            </div>
                            <div className="grid grid-cols-1 gap-4 mt-4">
                                <FloatingLabelSelect
                                    label="País de Operação Fiscal"
                                    value={formData.country}
                                    onChange={(e) => setField('country', e.target.value)}
                                >
                                    <option value=""></option>
                                    {COUNTRIES.map(c => <option key={c} value={c}>{c}</option>)}
                                </FloatingLabelSelect>
                            </div>
                        </div>

                        {/* Seção 4: Detalhes da Compra */}
                        <div>
                            <h3 className="text-gray-700 mb-4">Detalhes da Compra</h3>
                            <div className="grid grid-cols-3 gap-4">
                                <FloatingLabelCurrencyInput
                                    label="Valor Original da Compra"
                                    value={formData.originalPurchaseAmount}
                                    onChange={(value) => setField('originalPurchaseAmount', value)}
                                    required
                                    error={formErrors.originalPurchaseAmount}
                                />
                                <FloatingLabelInput
                                    label="Data da Compra"
                                    type="date"
                                    value={formData.purchaseDate}
                                    onChange={(e) => setField('purchaseDate', e.target.value)}
                                    required
                                    error={formErrors.purchaseDate}
                                />
                                <FloatingLabelSelect
                                    label="Método de Pagamento"
                                    value={formData.paymentMethod}
                                    onChange={(e) => setField('paymentMethod', e.target.value)}
                                >
                                    <option value=""></option>
                                    {PAYMENT_METHODS.map(m => <option key={m} value={m}>{m}</option>)}
                                </FloatingLabelSelect>
                            </div>
                            <div className="grid grid-cols-3 gap-4 mt-4">
                                <FloatingLabelInput
                                    label="Número de Parcelas Originais"
                                    type="number"
                                    value={formData.originalInstallments}
                                    onChange={(e) => setField('originalInstallments', e.target.value)}
                                    required
                                    error={formErrors.originalInstallments}
                                />
                                <FloatingLabelCurrencyInput
                                    label="Valor da Parcela"
                                    value={formData.installmentAmount}
                                    onChange={(value) => setField('installmentAmount', value)}
                                    required
                                    error={formErrors.installmentAmount}
                                />
                                <FloatingLabelInput
                                    label="Data de Início das Parcelas"
                                    type="date"
                                    value={formData.defaultStartDate}
                                    onChange={(e) => setField('defaultStartDate', e.target.value)}
                                    required
                                    error={formErrors.defaultStartDate}
                                />
                            </div>
                            <div className="grid grid-cols-3 gap-4 mt-4">
                                <FloatingLabelInput
                                    label="Parcelas Pagas"
                                    type="number"
                                    value={formData.paidInstallments}
                                    onChange={(e) => setField('paidInstallments', e.target.value)}
                                    required
                                />
                                <FloatingLabelCurrencyInput
                                    label="Juros Acumulados"
                                    value={formData.accruedInterest}
                                    onChange={(value) => setField('accruedInterest', value)}
                                    required
                                />
                                <FloatingLabelCurrencyInput
                                    label="Multas"
                                    value={formData.penalties}
                                    onChange={(value) => setField('penalties', value)}
                                    required
                                />
                            </div>
                        </div>

                        {/* Action Buttons */}
                        <div className="flex gap-3 justify-end pt-4 border-t">
                            <Button type="button" variant="outline" icon={X} onClick={handleCancel}>
                                Cancelar
                            </Button>
                            <Button type="submit" variant="primary" icon={Download}>
                                {editingDebtor ? 'Salvar' : 'Criar inadimplente'}
                            </Button>
                        </div>
                    </form>
                </div>
            </div>
        </div>
    );
}
