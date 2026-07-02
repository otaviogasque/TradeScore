'use client';
// v2
import { useState, useRef } from 'react';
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
const PAYMENT_METHODS = [
    'Asaas',
    'Bic Angola à Vista',
    'Bic Angola Parcelado',
    'Boleto',
    'Boleto Entrada a Pagar',
    'Boleto Parcelado',
    'Boleto Parcelado 1x',
    'Cartão de Crédito',
    'Cartão de Crédito - Asaas',
    'Cartão de Crédito - Asaas - à Vista - Manual',
    'Cartão de Crédito - Asaas - Manual',
    'Cartão de Crédito - À Vista - GetNet - Manual',
    'Cartão de Crédito - Cielo',
    'Cartão de Crédito - Cielo - à Vista - Manual',
    'Cartão de Crédito - Cielo - Manual',
    'Cartão de Crédito - Cielo Recorrente - Manual',
    'Cartão de Crédito - GetNet - Manual',
    'Cartão de Crédito à Vista - Asaas',
    'Cartão de Crédito à Vista - Cielo',
    'Cartão de Débito - GetNet - Manual',
    'CC Recorrente',
    'Criptomoeda à Vista',
    'Dinheiro',
    'Japão',
    'Meios Alternativos',
    'PayPal',
    'Paypal à Vista',
    'Paypal Parcelado',
    'Paypal Parcelado - Manual',
    'PIX GetNet Maquineta',
    'PIX Itaú',
    'PIX Rede Maquineta',
    'PIX Santander',
    'Principia',
    'Principia à Vista',
    'Remessa Online à Vista',
    'Remessa Online Parcelado',
    'Outros',
];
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

const COUNTRY_CODES: Record<string, string> = {
    'Afeganistão': 'af', 'África do Sul': 'za', 'Albânia': 'al', 'Alemanha': 'de',
    'Andorra': 'ad', 'Angola': 'ao', 'Antígua e Barbuda': 'ag', 'Arábia Saudita': 'sa',
    'Argélia': 'dz', 'Argentina': 'ar', 'Armênia': 'am', 'Austrália': 'au',
    'Áustria': 'at', 'Azerbaijão': 'az', 'Bahamas': 'bs', 'Bangladesh': 'bd',
    'Barbados': 'bb', 'Barein': 'bh', 'Bélgica': 'be', 'Belize': 'bz',
    'Benin': 'bj', 'Bielorrússia': 'by', 'Bolívia': 'bo', 'Bósnia e Herzegovina': 'ba',
    'Botsuana': 'bw', 'Brasil': 'br', 'Brunei': 'bn', 'Bulgária': 'bg',
    'Burquina Fasso': 'bf', 'Burundi': 'bi', 'Butão': 'bt', 'Cabo Verde': 'cv',
    'Camarões': 'cm', 'Camboja': 'kh', 'Canadá': 'ca', 'Catar': 'qa',
    'Cazaquistão': 'kz', 'Chade': 'td', 'Chile': 'cl', 'China': 'cn',
    'Chipre': 'cy', 'Colômbia': 'co', 'Comores': 'km', 'Congo': 'cg',
    'Coreia do Norte': 'kp', 'Coreia do Sul': 'kr', 'Costa do Marfim': 'ci', 'Costa Rica': 'cr',
    'Croácia': 'hr', 'Cuba': 'cu', 'Dinamarca': 'dk', 'Djibuti': 'dj',
    'Dominica': 'dm', 'Egito': 'eg', 'El Salvador': 'sv', 'Emirados Árabes Unidos': 'ae',
    'Equador': 'ec', 'Eritreia': 'er', 'Eslováquia': 'sk', 'Eslovênia': 'si',
    'Espanha': 'es', 'Estados Unidos': 'us', 'Estônia': 'ee', 'Etiópia': 'et',
    'Fiji': 'fj', 'Filipinas': 'ph', 'Finlândia': 'fi', 'França': 'fr',
    'Gabão': 'ga', 'Gâmbia': 'gm', 'Gana': 'gh', 'Geórgia': 'ge',
    'Granada': 'gd', 'Grécia': 'gr', 'Guatemala': 'gt', 'Guiana': 'gy',
    'Guiné': 'gn', 'Guiné-Bissau': 'gw', 'Guiné Equatorial': 'gq', 'Haiti': 'ht',
    'Honduras': 'hn', 'Hungria': 'hu', 'Iêmen': 'ye', 'Índia': 'in',
    'Indonésia': 'id', 'Irã': 'ir', 'Iraque': 'iq', 'Irlanda': 'ie',
    'Islândia': 'is', 'Israel': 'il', 'Itália': 'it', 'Jamaica': 'jm',
    'Japão': 'jp', 'Jordânia': 'jo', 'Kênia': 'ke', 'Kiribati': 'ki',
    'Kosovo': 'xk', 'Kuwait': 'kw', 'Laos': 'la', 'Lesoto': 'ls',
    'Letônia': 'lv', 'Líbano': 'lb', 'Libéria': 'lr', 'Líbia': 'ly',
    'Liechtenstein': 'li', 'Lituânia': 'lt', 'Luxemburgo': 'lu', 'Macedônia do Norte': 'mk',
    'Madagascar': 'mg', 'Malásia': 'my', 'Malawi': 'mw', 'Maldivas': 'mv',
    'Mali': 'ml', 'Malta': 'mt', 'Marrocos': 'ma', 'Maurício': 'mu',
    'Mauritânia': 'mr', 'México': 'mx', 'Micronésia': 'fm', 'Moçambique': 'mz',
    'Moldávia': 'md', 'Mônaco': 'mc', 'Mongólia': 'mn', 'Montenegro': 'me',
    'Myanmar': 'mm', 'Namíbia': 'na', 'Nauru': 'nr', 'Nepal': 'np',
    'Nicarágua': 'ni', 'Níger': 'ne', 'Nigéria': 'ng', 'Noruega': 'no',
    'Nova Zelândia': 'nz', 'Omã': 'om', 'Países Baixos': 'nl', 'Palau': 'pw',
    'Palestina': 'ps', 'Panamá': 'pa', 'Papua Nova Guiné': 'pg', 'Paquistão': 'pk',
    'Paraguai': 'py', 'Peru': 'pe', 'Polônia': 'pl', 'Portugal': 'pt',
    'Quênia': 'ke', 'Quirguistão': 'kg', 'Reino Unido': 'gb', 'República Centro-Africana': 'cf',
    'República Democrática do Congo': 'cd', 'República Dominicana': 'do', 'República Tcheca': 'cz', 'Romênia': 'ro',
    'Ruanda': 'rw', 'Rússia': 'ru', 'Salomão': 'sb', 'Samoa': 'ws',
    'San Marino': 'sm', 'Santa Lúcia': 'lc', 'São Cristóvão e Névis': 'kn', 'São Tomé e Príncipe': 'st',
    'São Vicente e Granadinas': 'vc', 'Senegal': 'sn', 'Serra Leoa': 'sl', 'Sérvia': 'rs',
    'Seychelles': 'sc', 'Singapura': 'sg', 'Síria': 'sy', 'Somália': 'so',
    'Sri Lanka': 'lk', 'Sudão': 'sd', 'Sudão do Sul': 'ss', 'Suécia': 'se',
    'Suíça': 'ch', 'Suriname': 'sr', 'Tailândia': 'th', 'Tanzânia': 'tz',
    'Timor-Leste': 'tl', 'Togo': 'tg', 'Tonga': 'to', 'Trinidad e Tobago': 'tt',
    'Tunísia': 'tn', 'Turcomenistão': 'tm', 'Turquia': 'tr', 'Tuvalu': 'tv',
    'Ucrânia': 'ua', 'Uganda': 'ug', 'Uruguai': 'uy', 'Uzbequistão': 'uz',
    'Vanuatu': 'vu', 'Vaticano': 'va', 'Venezuela': 've', 'Vietnã': 'vn',
    'Zâmbia': 'zm', 'Zimbábue': 'zw',
};

interface ZipResult { city: string; state: string; address?: string; source: string; }

async function lookupNominatim(zip: string, cc: string): Promise<ZipResult | null> {
    try {
        const url = `https://nominatim.openstreetmap.org/search?postalcode=${encodeURIComponent(zip)}&countrycodes=${cc}&format=json&addressdetails=1&limit=1`;
        const res = await fetch(url, { headers: { 'User-Agent': 'TradeScore/1.0' } });
        if (!res.ok) return null;
        const data = await res.json();
        if (!Array.isArray(data) || !data.length) return null;
        const a = data[0]?.address ?? {};
        const city = a.city || a.town || a.village || a.municipality || a.county || a.suburb || '';
        const state = a.state || a.province || a.region || '';
        if (!city && !state) return null;
        return { city, state, address: a.road || undefined, source: 'OpenStreetMap' };
    } catch { return null; }
}

async function lookupZippopotam(zip: string, cc: string): Promise<ZipResult | null> {
    try {
        const res = await fetch(`https://api.zippopotam.us/${cc}/${zip}`);
        if (!res.ok) return null;
        const data = await res.json();
        const place = data.places?.[0];
        if (!place) return null;
        return {
            city: place['place name'] || '',
            state: place['state abbreviation'] || place['state'] || '',
            source: 'Zippopotam',
        };
    } catch { return null; }
}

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

const KNOWN_PAYMENT_METHODS = PAYMENT_METHODS;

function initFormData(debtor: Debtor | null) {
    if (!debtor) {
        return {
            name: '', cpfCnpj: '', email: '', ddi: '', phone: '',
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
        ddi: debtor.ddi || '',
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
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [cepLoading, setCepLoading] = useState(false);
    const [cepError, setCepError] = useState('');
    const [cepNote, setCepNote] = useState('');
    const [addressLockedByCep, setAddressLockedByCep] = useState(false);
    const cepAbortRef = useRef<AbortController | null>(null);

    const priorityCountries = ['Brasil', ...getTopCountries(existingDebtors)];

    const setField = <K extends keyof typeof formData>(key: K, value: typeof formData[K]) => {
        setFormData(prev => ({ ...prev, [key]: value }));
        setFormErrors(prev => ({ ...prev, [key]: undefined }));
    };

    const handleCepChange = async (raw: string) => {
        const isBrazil = !formData.country || formData.country === 'Brasil';
        if (!isBrazil) {
            setField('zipCode', raw);
            setCepError('');
            setCepNote('');
            setAddressLockedByCep(false);
            return;
        }

        const digits = raw.replace(/\D/g, '').slice(0, 8);
        const formatted = digits.length > 5 ? `${digits.slice(0, 5)}-${digits.slice(5)}` : digits;
        setField('zipCode', formatted);
        setCepError('');
        setCepNote('');

        if (digits.length < 8) { setAddressLockedByCep(false); return; }

        cepAbortRef.current?.abort();
        const ctrl = new AbortController();
        cepAbortRef.current = ctrl;

        setCepLoading(true);
        try {
            const res = await fetch(`https://viacep.com.br/ws/${digits}/json/`, { signal: ctrl.signal });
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
                setCepNote('Endereço preenchido via CEP — edite o CEP para alterar');
            }
        } catch (err: any) {
            if (err?.name !== 'AbortError') {
                setCepError('Erro ao buscar CEP');
                setAddressLockedByCep(false);
            }
        } finally {
            setCepLoading(false);
        }
    };

    const handleZipBlur = async () => {
        const isBrazil = !formData.country || formData.country === 'Brasil';
        if (isBrazil || !formData.zipCode) return;

        const countryCode = COUNTRY_CODES[formData.country];
        if (!countryCode) {
            setCepNote('Busca automática não disponível para este país — preencha manualmente');
            return;
        }

        setCepLoading(true);
        setCepError('');
        setCepNote('');
        try {
            const result = (await lookupNominatim(formData.zipCode, countryCode))
                ?? (await lookupZippopotam(formData.zipCode, countryCode));

            if (!result) {
                setCepError('Código postal não encontrado — preencha manualmente');
            } else {
                setFormData(prev => ({ ...prev, city: result.city, state: result.state }));
                setFormErrors(prev => ({ ...prev, city: undefined, state: undefined, zipCode: undefined }));
                setCepNote(`Cidade e estado preenchidos via ${result.source} — insira o logradouro manualmente`);
            }
        } catch {
            setCepError('Erro ao buscar código postal');
        } finally {
            setCepLoading(false);
        }
    };

    const handleCountryChange = (val: string) => {
        setFormData(prev => ({ ...prev, country: val, zipCode: '', address: '', city: '', state: '' }));
        setFormErrors(prev => ({ ...prev, country: undefined, zipCode: undefined, address: undefined, city: undefined, state: undefined }));
        setCepError('');
        setCepNote('');
        setAddressLockedByCep(false);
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
        if (isSubmitting) return;

        const errors = validateDebtorForm(formData as Record<string, string>);
        if (Object.keys(errors).length > 0) {
            setFormErrors(errors);
            return;
        }
        setFormErrors({});
        setIsSubmitting(true);

        const payload = {
            name: formData.name,
            cpfCnpj: formData.cpfCnpj,
            email: formData.email || undefined,
            ddi: formData.ddi || undefined,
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
            totalDebt: totalDebt > 0 ? totalDebt : undefined,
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
                    module: 'devedores',
                    entityId: editingDebtor.id,
                    details: `Editado inadimplente: ${formData.name}`,
                });
                toast.success(`Inadimplente ${formData.name} atualizado com sucesso`);
            } else {
                const newDebtor = await debtorsService.create(payload);
                auditService.create({
                    action: 'Criar',
                    module: 'devedores',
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
            setIsSubmitting(false);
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
                                <div className="flex gap-2">
                                    <div className="w-24 shrink-0">
                                        <FloatingLabelInput
                                            label="DDI"
                                            type="text"
                                            value={formData.ddi}
                                            onChange={(e) => setField('ddi', e.target.value.replace(/\D/g, '').slice(0, 3))}
                                            placeholder="55"
                                        />
                                    </div>
                                    <div className="flex-1">
                                        <FloatingLabelInput
                                            label="Telefone"
                                            type="tel"
                                            value={formData.phone}
                                            onChange={(e) => setField('phone', e.target.value.replace(/[^0-9\s\-()]/g, '').slice(0, 15 - (formData.ddi?.length || 0)))}
                                            required
                                            error={formErrors.phone}
                                        />
                                    </div>
                                </div>
                                <FloatingLabelInput
                                    label="CPF"
                                    type="text"
                                    value={formData.cpfCnpj}
                                    onChange={(e) => {
                                        const digits = e.target.value.replace(/\D/g, '').slice(0, 11);
                                        let formatted = digits;
                                        if (digits.length > 9) formatted = `${digits.slice(0,3)}.${digits.slice(3,6)}.${digits.slice(6,9)}-${digits.slice(9)}`;
                                        else if (digits.length > 6) formatted = `${digits.slice(0,3)}.${digits.slice(3,6)}.${digits.slice(6)}`;
                                        else if (digits.length > 3) formatted = `${digits.slice(0,3)}.${digits.slice(3)}`;
                                        setField('cpfCnpj', formatted);
                                    }}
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
                                <div className="col-span-2">
                                    <FloatingLabelCombobox
                                        label="País"
                                        value={formData.country}
                                        onChange={handleCountryChange}
                                        options={COUNTRIES}
                                        priorityOptions={priorityCountries}
                                    />
                                </div>
                                <div>
                                    <FloatingLabelInput
                                        label={formData.country && formData.country !== 'Brasil' ? 'Código Postal' : 'CEP'}
                                        type="text"
                                        value={formData.zipCode}
                                        onChange={(e) => handleCepChange(e.target.value)}
                                        onBlur={handleZipBlur}
                                        required
                                        error={formErrors.zipCode}
                                        placeholder={!formData.country || formData.country === 'Brasil' ? '00000-000' : ''}
                                    />
                                    {cepLoading && (
                                        <p className="text-xs text-blue-500 mt-1 ml-1">Buscando endereço…</p>
                                    )}
                                    {cepError && !cepLoading && (
                                        <p className="text-xs text-red-500 mt-1 ml-1">{cepError}</p>
                                    )}
                                    {cepNote && !cepLoading && !cepError && (
                                        <p className="text-xs text-gray-400 mt-1 ml-1">{cepNote}</p>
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
                            <div className="grid grid-cols-2 gap-4 mt-4">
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
                                    max={new Date().toISOString().split('T')[0]}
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
                                    max={new Date().toISOString().split('T')[0]}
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
                            <Button type="submit" variant="primary" disabled={isSubmitting}>
                                {isSubmitting ? 'Salvando...' : 'Salvar'}
                            </Button>
                        </div>
                    </form>
                </div>
            </div>
        </div>
    );
}
