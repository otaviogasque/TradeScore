'use client';

import { useState } from 'react';
import { Debtor, DebtorStatus } from '@/features/debtors/types/debtor.types';
import { User } from '@/features/users/types/user.types';
import { debtorsService } from '@/features/debtors/services/debtors.service';
import { auditService } from '@/features/audit/services/audit.service';
import { validateDebtorForm, DebtorFormErrors } from '@/features/debtors/schemas/debtor-schema';
import { formatCurrency } from '@/lib/utils/formatters';
import { toast } from 'sonner';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { FloatingLabelInput, FloatingLabelSelect, FloatingLabelCombobox } from '@/components/ui/FloatingLabelInput';
import { FloatingLabelCurrencyInput } from '@/components/ui/CurrencyInput';

const PRODUCTS = ['Tribo', 'Aldeia', 'Upgrade'];
const PAYMENT_METHODS = ['Asaas', 'Boleto', 'Cartão de Crédito', 'PayPal', 'CC Recorrente', 'Meios Alternativos', 'Outros'];
const COUNTRIES = [
    'Afeganistão', 'África do Sul', 'Albânia', 'Alemanha', 'Andorra', 'Angola', 'Antígua e Barbuda',
    'Arábia Saudita', 'Argélia', 'Argentina', 'Armênia', 'Austrália', 'Áustria', 'Azerbaijão',
    'Bahamas', 'Bangladesh', 'Barbados', 'Barein', 'Bélgica', 'Belize', 'Benin', 'Bielorrússia',
    'Bolívia', 'Bósnia e Herzegovina', 'Botsuana', 'Brasil', 'Brunei', 'Bulgária', 'Burquina Fasso',
    'Burundi', 'Butão', 'Cabo Verde', 'Camarões', 'Camboja', 'Canadá', 'Catar', 'Cazaquistão',
    'Chade', 'Chile', 'China', 'Chipre', 'Colômbia', 'Comores', 'Congo', 'Coreia do Norte',
    'Coreia do Sul', 'Costa do Marfim', 'Costa Rica', 'Croácia', 'Cuba', 'Dinamarca', 'Djibuti',
    'Dominica', 'Egito', 'El Salvador', 'Emirados Árabes Unidos', 'Equador', 'Eritreia', 'Eslováquia',
    'Eslovênia', 'Espanha', 'Estados Unidos', 'Estônia', 'Etiópia', 'Fiji', 'Filipinas', 'Finlândia',
    'França', 'Gabão', 'Gâmbia', 'Gana', 'Geórgia', 'Granada', 'Grécia', 'Guatemala', 'Guiana',
    'Guiné', 'Guiné-Bissau', 'Guiné Equatorial', 'Haiti', 'Honduras', 'Hungria', 'Iêmen', 'Índia',
    'Indonésia', 'Irã', 'Iraque', 'Irlanda', 'Islândia', 'Israel', 'Itália', 'Jamaica', 'Japão',
    'Jordânia', 'Kênia', 'Kiribati', 'Kosovo', 'Kuwait', 'Laos', 'Lesoto', 'Letônia', 'Líbano',
    'Libéria', 'Líbia', 'Liechtenstein', 'Lituânia', 'Luxemburgo', 'Macedônia do Norte', 'Madagascar',
    'Malásia', 'Malawi', 'Maldivas', 'Mali', 'Malta', 'Marrocos', 'Maurício', 'Mauritânia', 'México',
    'Micronésia', 'Moçambique', 'Moldávia', 'Mônaco', 'Mongólia', 'Montenegro', 'Myanmar', 'Namíbia',
    'Nauru', 'Nepal', 'Nicarágua', 'Níger', 'Nigéria', 'Noruega', 'Nova Zelândia', 'Omã', 'Países Baixos',
    'Palau', 'Palestina', 'Panamá', 'Papua Nova Guiné', 'Paquistão', 'Paraguai', 'Peru', 'Polônia',
    'Portugal', 'Quênia', 'Quirguistão', 'Reino Unido', 'República Centro-Africana',
    'República Democrática do Congo', 'República Dominicana', 'República Tcheca', 'Romênia', 'Ruanda',
    'Rússia', 'Salomão', 'Samoa', 'San Marino', 'Santa Lúcia', 'São Cristóvão e Névis',
    'São Tomé e Príncipe', 'São Vicente e Granadinas', 'Senegal', 'Serra Leoa', 'Sérvia', 'Seychelles',
    'Singapura', 'Síria', 'Somália', 'Sri Lanka', 'Sudão', 'Sudão do Sul', 'Suécia', 'Suíça',
    'Suriname', 'Tailândia', 'Tanzânia', 'Timor-Leste', 'Togo', 'Tonga', 'Trinidad e Tobago', 'Tunísia',
    'Turcomenistão', 'Turquia', 'Tuvalu', 'Ucrânia', 'Uganda', 'Uruguai', 'Uzbequistão', 'Vanuatu',
    'Vaticano', 'Venezuela', 'Vietnã', 'Zâmbia', 'Zimbábue',
];

interface DebtorFormModalProps {
    editingDebtor: Debtor | null;
    sellers: User[];
    existingDebtors?: Debtor[];
    editingFromDetail?: boolean;
    onClose: () => void;
    onSuccess: () => void;
    onBackToDetail?: () => void;
}

const toDateInput = (value?: string | null) => {
    if (!value) return '';
    return value.split('T')[0];
};

const KNOWN_PAYMENT_METHODS = ['Asaas', 'Boleto', 'Cartão de Crédito', 'PayPal', 'CC Recorrente', 'Meios Alternativos', 'Outros'];

function initFormData(debtor: Debtor | null) {
    if (!debtor) {
        return {
            name: '', cpfCnpj: '', email: '', phone: '',
            address: '', number: '', complement: '',
            city: '', state: '', zipCode: '', country: '',
            product: '', paymentMethod: '', paymentMethodOther: '',
            originalPurchaseAmount: '', purchaseDate: '',
            originalInstallments: '', installmentAmount: '',
            defaultStartDate: '', paidInstallments: '',
            accruedInterest: '', penalties: '',
        };
    }
    const isKnown = KNOWN_PAYMENT_METHODS.includes(debtor.paymentMethod || '');
    return {
        name: debtor.name,
        cpfCnpj: debtor.cpfCnpj,
        email: debtor.email,
        phone: debtor.phone,
        address: debtor.address,
        number: '',
        complement: '',
        city: debtor.city,
        state: debtor.state,
        zipCode: debtor.zipCode,
        country: debtor.country || '',
        product: debtor.product || '',
        paymentMethod: isKnown ? (debtor.paymentMethod || '') : 'Outros',
        paymentMethodOther: isKnown ? '' : (debtor.paymentMethod || ''),
        originalPurchaseAmount: debtor.originalPurchaseAmount ? debtor.originalPurchaseAmount.toString() : '',
        purchaseDate: toDateInput(debtor.purchaseDate),
        originalInstallments: debtor.originalInstallments ? debtor.originalInstallments.toString() : '',
        installmentAmount: debtor.installmentAmount ? debtor.installmentAmount.toString() : '',
        defaultStartDate: toDateInput(debtor.defaultStartDate),
        paidInstallments: debtor.paidInstallments ? debtor.paidInstallments.toString() : '',
        accruedInterest: debtor.accruedInterest ? debtor.accruedInterest.toString() : '',
        penalties: debtor.penalties ? debtor.penalties.toString() : '',
    };
}

const FALLBACK_FOUR = ['Portugal', 'Angola', 'Estados Unidos', 'Japão'];

function getTopCountries(debtors: Debtor[]): string[] {
    const freq: Record<string, number> = {};
    for (const d of debtors) {
        if (d.country && d.country !== 'Brasil') freq[d.country] = (freq[d.country] ?? 0) + 1;
    }
    const frequent = Object.entries(freq)
        .filter(([, count]) => count > 1)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4)
        .map(([country]) => country);

    const frequentSet = new Set(frequent);
    const fillers = FALLBACK_FOUR.filter(c => !frequentSet.has(c));
    return [...frequent, ...fillers].slice(0, 4);
}

export function DebtorFormModal({
    editingDebtor,
    sellers,
    existingDebtors = [],
    editingFromDetail = false,
    onClose,
    onSuccess,
    onBackToDetail,
}: DebtorFormModalProps) {
    const [formData, setFormData] = useState(initFormData(editingDebtor));
    const [formErrors, setFormErrors] = useState<DebtorFormErrors>({});
    const [cepLoading, setCepLoading] = useState(false);
    const [cepError, setCepError] = useState('');
    const [addressLockedByCep, setAddressLockedByCep] = useState(false);

    const priorityCountries = ['Brasil', ...getTopCountries(existingDebtors)];

    const setField = <K extends keyof typeof formData>(key: K, value: typeof formData[K]) => {
        setFormData(prev => ({ ...prev, [key]: value }));
        setFormErrors(prev => ({ ...prev, [key]: undefined }));
    };

    const handleCepChange = async (raw: string) => {
        const digits = raw.replace(/\D/g, '').slice(0, 8);
        const formatted = digits.length > 5 ? `${digits.slice(0, 5)}-${digits.slice(5)}` : digits;
        setField('zipCode', formatted);
        setCepError('');

        if (digits.length < 8) {
            setAddressLockedByCep(false);
            return;
        }

        setCepLoading(true);
        try {
            const res = await fetch(`https://viacep.com.br/ws/${digits}/json/`);
            const data = await res.json();
            if (data.erro) {
                setCepError('CEP não encontrado');
                setAddressLockedByCep(false);
            } else {
                setFormData(prev => ({
                    ...prev,
                    zipCode: formatted,
                    address: data.logradouro
                        ? `${data.logradouro}${data.bairro ? ', ' + data.bairro : ''}`
                        : prev.address,
                    city: data.localidade || prev.city,
                    state: data.uf || prev.state,
                    country: 'Brasil',
                }));
                setFormErrors(prev => ({ ...prev, address: undefined, city: undefined, state: undefined, zipCode: undefined }));
                setAddressLockedByCep(true);
            }
        } catch {
            setCepError('Erro ao buscar CEP');
            setAddressLockedByCep(false);
        } finally {
            setCepLoading(false);
        }
    };

    // Cálculos do Resumo
    const originalAmount = parseFloat(formData.originalPurchaseAmount) || 0;
    const paidInstallmentsNum = parseInt(formData.paidInstallments) || 0;
    const totalInstallments = parseInt(formData.originalInstallments) || 0;
    const installmentValue = parseFloat(formData.installmentAmount) || 0;
    const interest = parseFloat(formData.accruedInterest) || 0;
    const penaltiesNum = parseFloat(formData.penalties) || 0;

    const paidAmount = paidInstallmentsNum * installmentValue;
    const totalDebt = originalAmount + interest + penaltiesNum - paidAmount;
    const pendingInstallments = Math.max(0, totalInstallments - paidInstallmentsNum);

    let daysOverdue = 0;
    if (formData.defaultStartDate) {
        const today = new Date();
        const defaultDate = new Date(formData.defaultStartDate);
        if (!isNaN(defaultDate.getTime())) {
            daysOverdue = Math.ceil(Math.abs(today.getTime() - defaultDate.getTime()) / (1000 * 60 * 60 * 24));
        }
    }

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
            address: [
                formData.address,
                formData.number,
                formData.complement,
            ].filter(Boolean).join(', ') || undefined,
            city: formData.city || undefined,
            state: formData.state || undefined,
            zipCode: formData.zipCode || undefined,
            country: formData.country || undefined,
            status: (editingDebtor?.status ?? 'ativo') as DebtorStatus,
            debtAmount: totalDebt > 0 ? totalDebt : undefined,
            debtDate: editingDebtor?.debtDate ?? formData.defaultStartDate ?? new Date().toISOString().split('T')[0],
            product: formData.product || undefined,
            originalPurchaseAmount: formData.originalPurchaseAmount ? parseFloat(formData.originalPurchaseAmount) : undefined,
            purchaseDate: formData.purchaseDate || undefined,
            paymentMethod: formData.paymentMethod === 'Outros'
                ? (formData.paymentMethodOther || 'Outros')
                : (formData.paymentMethod || undefined),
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
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
            <div className="bg-white rounded-lg shadow-xl max-w-5xl w-full max-h-[90vh] overflow-y-auto">
                <div className="p-6">
                    <h2 className="text-gray-900 mb-6">
                        {editingDebtor ? 'Editar Inadimplente' : 'Criar Inadimplente'}
                    </h2>

                    <form onSubmit={handleSubmit} className="space-y-6">

                        {/* Seção 1: Dados Pessoais */}
                        <div>
                            <h3 className="text-gray-700 mb-4">Dados Pessoais</h3>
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
                                    label="Email"
                                    type="email"
                                    value={formData.email}
                                    onChange={(e) => setField('email', e.target.value)}
                                    required
                                    error={formErrors.email}
                                />
                            </div>
                            <div className="grid grid-cols-2 gap-4 mt-4">
                                <FloatingLabelInput
                                    label="Telefone"
                                    type="tel"
                                    value={formData.phone}
                                    onChange={(e) => setField('phone', e.target.value)}
                                    required
                                    error={formErrors.phone}
                                />
                                <FloatingLabelInput
                                    label="CPF/CNPJ"
                                    type="text"
                                    value={formData.cpfCnpj}
                                    onChange={(e) => setField('cpfCnpj', e.target.value)}
                                    required
                                    disabled={!!editingDebtor}
                                    error={formErrors.cpfCnpj}
                                />
                            </div>
                        </div>

                        {/* Seção 2: Endereço */}
                        <div>
                            <h3 className="text-gray-700 mb-4">Endereço</h3>
                            {/* CEP primeiro — auto-preenche os demais campos via ViaCEP */}
                            <div className="grid grid-cols-3 gap-4">
                                <div>
                                    <FloatingLabelInput
                                        label="CEP"
                                        type="text"
                                        value={formData.zipCode}
                                        onChange={(e) => handleCepChange(e.target.value)}
                                        required
                                        error={formErrors.zipCode}
                                        placeholder="00000-000"
                                    />
                                    {cepLoading && (
                                        <p className="text-xs text-blue-500 mt-1 ml-1">Buscando endereço…</p>
                                    )}
                                    {cepError && !cepLoading && (
                                        <p className="text-xs text-red-500 mt-1 ml-1">{cepError}</p>
                                    )}
                                </div>
                            </div>
                            <div className="grid grid-cols-1 gap-4 mt-4">
                                <div>
                                    <FloatingLabelInput
                                        label="Endereço (Logradouro)"
                                        type="text"
                                        value={formData.address}
                                        onChange={(e) => setField('address', e.target.value)}
                                        required
                                        error={formErrors.address}
                                        disabled={addressLockedByCep}
                                    />
                                    {addressLockedByCep && (
                                        <p className="text-xs text-gray-400 mt-1 ml-1">Preenchido via CEP — edite o CEP para alterar</p>
                                    )}
                                </div>
                            </div>
                            <div className="grid grid-cols-3 gap-4 mt-4">
                                <FloatingLabelInput
                                    label="Número"
                                    type="text"
                                    value={formData.number}
                                    onChange={(e) => setField('number', e.target.value)}
                                />
                                <div className="col-span-2">
                                    <FloatingLabelInput
                                        label="Complemento"
                                        type="text"
                                        value={formData.complement}
                                        onChange={(e) => setField('complement', e.target.value)}
                                        placeholder="Apto, Bloco, Sala..."
                                    />
                                </div>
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
                                <FloatingLabelCombobox
                                    label="País"
                                    value={formData.country}
                                    onChange={(val) => setField('country', val)}
                                    options={COUNTRIES}
                                    priorityOptions={priorityCountries}
                                />
                            </div>
                        </div>

                        {/* Seção 3: Dados da Compra Original */}
                        <div>
                            <h3 className="text-gray-700 mb-4">Dados da Compra Original</h3>
                            <div className="grid grid-cols-3 gap-4">
                                <FloatingLabelSelect
                                    label="Produto Adquirido"
                                    value={formData.product}
                                    onChange={(e) => setField('product', e.target.value)}
                                    required
                                >
                                    <option value="" disabled hidden></option>
                                    {PRODUCTS.map(p => <option key={p} value={p}>{p}</option>)}
                                </FloatingLabelSelect>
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
                            </div>
                            <div className="grid grid-cols-3 gap-4 mt-4">
                                <div className={formData.paymentMethod === 'Outros' ? 'col-span-1' : ''}>
                                    <FloatingLabelSelect
                                        label="Forma de Pagamento"
                                        value={formData.paymentMethod}
                                        onChange={(e) => {
                                            setField('paymentMethod', e.target.value);
                                            if (e.target.value !== 'Outros') setField('paymentMethodOther', '');
                                        }}
                                    >
                                        <option value="" disabled hidden></option>
                                        {PAYMENT_METHODS.map(m => <option key={m} value={m}>{m}</option>)}
                                    </FloatingLabelSelect>
                                </div>
                                {formData.paymentMethod === 'Outros' && (
                                    <FloatingLabelInput
                                        label="Especifique"
                                        type="text"
                                        value={formData.paymentMethodOther}
                                        onChange={(e) => setField('paymentMethodOther', e.target.value)}
                                        required
                                    />
                                )}
                                <FloatingLabelInput
                                    label="Número de Parcelas Originais"
                                    type="number"
                                    min="1"
                                    value={formData.originalInstallments}
                                    onChange={(e) => setField('originalInstallments', e.target.value)}
                                    required
                                    error={formErrors.originalInstallments}
                                />
                                <FloatingLabelCurrencyInput
                                    label="Valor de Cada Parcela"
                                    value={formData.installmentAmount}
                                    onChange={(value) => setField('installmentAmount', value)}
                                    required
                                    error={formErrors.installmentAmount}
                                />
                            </div>
                        </div>

                        {/* Seção 4: Inadimplência */}
                        <div>
                            <h3 className="text-gray-700 mb-4">Inadimplência</h3>
                            <div className="grid grid-cols-3 gap-4">
                                <FloatingLabelInput
                                    label="Data de Início da Inadimplência"
                                    type="date"
                                    value={formData.defaultStartDate}
                                    onChange={(e) => setField('defaultStartDate', e.target.value)}
                                    required
                                    error={formErrors.defaultStartDate}
                                />
                                <FloatingLabelInput
                                    label="Número de Parcelas Pagas"
                                    type="number"
                                    min="0"
                                    value={formData.paidInstallments}
                                    onChange={(e) => setField('paidInstallments', e.target.value)}
                                />
                                <div />
                            </div>
                            <div className="grid grid-cols-2 gap-4 mt-4">
                                <FloatingLabelCurrencyInput
                                    label="Juros Acumulados"
                                    value={formData.accruedInterest}
                                    onChange={(value) => setField('accruedInterest', value)}
                                />
                                <FloatingLabelCurrencyInput
                                    label="Multas"
                                    value={formData.penalties}
                                    onChange={(value) => setField('penalties', value)}
                                />
                            </div>
                        </div>

                        {/* Seção 5: Resumo (Apenas Leitura) */}
                        <div className="bg-gray-50 rounded-lg p-6 border-2 border-gray-200">
                            <h3 className="text-gray-700 mb-4">Resumo</h3>
                            <div className="grid grid-cols-3 gap-6">
                                <div>
                                    <label className="text-gray-600 text-sm block mb-1">Valor Total da Dívida Calculado</label>
                                    <div className="text-gray-900 text-lg font-semibold">{formatCurrency(totalDebt)}</div>
                                </div>
                                <div>
                                    <label className="text-gray-600 text-sm block mb-1">Número de Parcelas Pendentes</label>
                                    <div className="text-gray-900 text-lg font-semibold">{pendingInstallments} parcelas</div>
                                </div>
                                <div>
                                    <label className="text-gray-600 text-sm block mb-1">Dias em Atraso</label>
                                    <div className="text-gray-900 text-lg font-semibold">{daysOverdue} dias</div>
                                </div>
                            </div>
                            <div className="mt-4 pt-4 border-t border-gray-300">
                                <p className="text-sm text-gray-600">
                                    <strong>Cálculo:</strong> Valor Original ({formatCurrency(originalAmount)}) + Juros ({formatCurrency(interest)}) + Multas ({formatCurrency(penaltiesNum)}) - Pago ({formatCurrency(paidAmount)})
                                </p>
                            </div>
                        </div>

                        {/* Botões de Ação */}
                        <div className="flex gap-3 justify-end pt-4 border-t">
                            <Button type="button" variant="outline" icon={X} onClick={handleCancel}>
                                Cancelar
                            </Button>
                            <Button type="submit" variant="primary">
                                Salvar
                            </Button>
                        </div>
                    </form>
                </div>
            </div>
        </div>
    );
}
