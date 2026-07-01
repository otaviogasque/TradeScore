'use client';
// v2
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
const PAYMENT_METHODS = [
    'Asaas',
    'Bic Angola Ã  Vista',
    'Bic Angola Parcelado',
    'Boleto',
    'Boleto Entrada a Pagar',
    'Boleto Parcelado',
    'Boleto Parcelado 1x',
    'CartÃ£o de CrÃ©dito',
    'CartÃ£o de CrÃ©dito - Asaas',
    'CartÃ£o de CrÃ©dito - Asaas - Ã  Vista - Manual',
    'CartÃ£o de CrÃ©dito - Asaas - Manual',
    'CartÃ£o de CrÃ©dito - Ã€ Vista - GetNet - Manual',
    'CartÃ£o de CrÃ©dito - Cielo',
    'CartÃ£o de CrÃ©dito - Cielo - Ã  Vista - Manual',
    'CartÃ£o de CrÃ©dito - Cielo - Manual',
    'CartÃ£o de CrÃ©dito - Cielo Recorrente - Manual',
    'CartÃ£o de CrÃ©dito - GetNet - Manual',
    'CartÃ£o de CrÃ©dito Ã  Vista - Asaas',
    'CartÃ£o de CrÃ©dito Ã  Vista - Cielo',
    'CartÃ£o de DÃ©bito - GetNet - Manual',
    'CC Recorrente',
    'Criptomoeda Ã  Vista',
    'Dinheiro',
    'JapÃ£o',
    'Meios Alternativos',
    'PayPal',
    'Paypal Ã  Vista',
    'Paypal Parcelado',
    'Paypal Parcelado - Manual',
    'PIX GetNet Maquineta',
    'PIX ItaÃº',
    'PIX Rede Maquineta',
    'PIX Santander',
    'Principia',
    'Principia Ã  Vista',
    'Remessa Online Ã  Vista',
    'Remessa Online Parcelado',
    'Outros',
];
const COUNTRIES = [
    'AfeganistÃ£o', 'Ãfrica do Sul', 'AlbÃ¢nia', 'Alemanha', 'Andorra', 'Angola', 'AntÃ­gua e Barbuda',
    'ArÃ¡bia Saudita', 'ArgÃ©lia', 'Argentina', 'ArmÃªnia', 'AustrÃ¡lia', 'Ãustria', 'AzerbaijÃ£o',
    'Bahamas', 'Bangladesh', 'Barbados', 'Barein', 'BÃ©lgica', 'Belize', 'Benin', 'BielorrÃºssia',
    'BolÃ­via', 'BÃ³snia e Herzegovina', 'Botsuana', 'Brasil', 'Brunei', 'BulgÃ¡ria', 'Burquina Fasso',
    'Burundi', 'ButÃ£o', 'Cabo Verde', 'CamarÃµes', 'Camboja', 'CanadÃ¡', 'Catar', 'CazaquistÃ£o',
    'Chade', 'Chile', 'China', 'Chipre', 'ColÃ´mbia', 'Comores', 'Congo', 'Coreia do Norte',
    'Coreia do Sul', 'Costa do Marfim', 'Costa Rica', 'CroÃ¡cia', 'Cuba', 'Dinamarca', 'Djibuti',
    'Dominica', 'Egito', 'El Salvador', 'Emirados Ãrabes Unidos', 'Equador', 'Eritreia', 'EslovÃ¡quia',
    'EslovÃªnia', 'Espanha', 'Estados Unidos', 'EstÃ´nia', 'EtiÃ³pia', 'Fiji', 'Filipinas', 'FinlÃ¢ndia',
    'FranÃ§a', 'GabÃ£o', 'GÃ¢mbia', 'Gana', 'GeÃ³rgia', 'Granada', 'GrÃ©cia', 'Guatemala', 'Guiana',
    'GuinÃ©', 'GuinÃ©-Bissau', 'GuinÃ© Equatorial', 'Haiti', 'Honduras', 'Hungria', 'IÃªmen', 'Ãndia',
    'IndonÃ©sia', 'IrÃ£', 'Iraque', 'Irlanda', 'IslÃ¢ndia', 'Israel', 'ItÃ¡lia', 'Jamaica', 'JapÃ£o',
    'JordÃ¢nia', 'KÃªnia', 'Kiribati', 'Kosovo', 'Kuwait', 'Laos', 'Lesoto', 'LetÃ´nia', 'LÃ­bano',
    'LibÃ©ria', 'LÃ­bia', 'Liechtenstein', 'LituÃ¢nia', 'Luxemburgo', 'MacedÃ´nia do Norte', 'Madagascar',
    'MalÃ¡sia', 'Malawi', 'Maldivas', 'Mali', 'Malta', 'Marrocos', 'MaurÃ­cio', 'MauritÃ¢nia', 'MÃ©xico',
    'MicronÃ©sia', 'MoÃ§ambique', 'MoldÃ¡via', 'MÃ´naco', 'MongÃ³lia', 'Montenegro', 'Myanmar', 'NamÃ­bia',
    'Nauru', 'Nepal', 'NicarÃ¡gua', 'NÃ­ger', 'NigÃ©ria', 'Noruega', 'Nova ZelÃ¢ndia', 'OmÃ£', 'PaÃ­ses Baixos',
    'Palau', 'Palestina', 'PanamÃ¡', 'Papua Nova GuinÃ©', 'PaquistÃ£o', 'Paraguai', 'Peru', 'PolÃ´nia',
    'Portugal', 'QuÃªnia', 'QuirguistÃ£o', 'Reino Unido', 'RepÃºblica Centro-Africana',
    'RepÃºblica DemocrÃ¡tica do Congo', 'RepÃºblica Dominicana', 'RepÃºblica Tcheca', 'RomÃªnia', 'Ruanda',
    'RÃºssia', 'SalomÃ£o', 'Samoa', 'San Marino', 'Santa LÃºcia', 'SÃ£o CristÃ³vÃ£o e NÃ©vis',
    'SÃ£o TomÃ© e PrÃ­ncipe', 'SÃ£o Vicente e Granadinas', 'Senegal', 'Serra Leoa', 'SÃ©rvia', 'Seychelles',
    'Singapura', 'SÃ­ria', 'SomÃ¡lia', 'Sri Lanka', 'SudÃ£o', 'SudÃ£o do Sul', 'SuÃ©cia', 'SuÃ­Ã§a',
    'Suriname', 'TailÃ¢ndia', 'TanzÃ¢nia', 'Timor-Leste', 'Togo', 'Tonga', 'Trinidad e Tobago', 'TunÃ­sia',
    'TurcomenistÃ£o', 'Turquia', 'Tuvalu', 'UcrÃ¢nia', 'Uganda', 'Uruguai', 'UzbequistÃ£o', 'Vanuatu',
    'Vaticano', 'Venezuela', 'VietnÃ£', 'ZÃ¢mbia', 'ZimbÃ¡bue',
];

const COUNTRY_CODES: Record<string, string> = {
    'AfeganistÃ£o': 'af', 'Ãfrica do Sul': 'za', 'AlbÃ¢nia': 'al', 'Alemanha': 'de',
    'Andorra': 'ad', 'Angola': 'ao', 'AntÃ­gua e Barbuda': 'ag', 'ArÃ¡bia Saudita': 'sa',
    'ArgÃ©lia': 'dz', 'Argentina': 'ar', 'ArmÃªnia': 'am', 'AustrÃ¡lia': 'au',
    'Ãustria': 'at', 'AzerbaijÃ£o': 'az', 'Bahamas': 'bs', 'Bangladesh': 'bd',
    'Barbados': 'bb', 'Barein': 'bh', 'BÃ©lgica': 'be', 'Belize': 'bz',
    'Benin': 'bj', 'BielorrÃºssia': 'by', 'BolÃ­via': 'bo', 'BÃ³snia e Herzegovina': 'ba',
    'Botsuana': 'bw', 'Brasil': 'br', 'Brunei': 'bn', 'BulgÃ¡ria': 'bg',
    'Burquina Fasso': 'bf', 'Burundi': 'bi', 'ButÃ£o': 'bt', 'Cabo Verde': 'cv',
    'CamarÃµes': 'cm', 'Camboja': 'kh', 'CanadÃ¡': 'ca', 'Catar': 'qa',
    'CazaquistÃ£o': 'kz', 'Chade': 'td', 'Chile': 'cl', 'China': 'cn',
    'Chipre': 'cy', 'ColÃ´mbia': 'co', 'Comores': 'km', 'Congo': 'cg',
    'Coreia do Norte': 'kp', 'Coreia do Sul': 'kr', 'Costa do Marfim': 'ci', 'Costa Rica': 'cr',
    'CroÃ¡cia': 'hr', 'Cuba': 'cu', 'Dinamarca': 'dk', 'Djibuti': 'dj',
    'Dominica': 'dm', 'Egito': 'eg', 'El Salvador': 'sv', 'Emirados Ãrabes Unidos': 'ae',
    'Equador': 'ec', 'Eritreia': 'er', 'EslovÃ¡quia': 'sk', 'EslovÃªnia': 'si',
    'Espanha': 'es', 'Estados Unidos': 'us', 'EstÃ´nia': 'ee', 'EtiÃ³pia': 'et',
    'Fiji': 'fj', 'Filipinas': 'ph', 'FinlÃ¢ndia': 'fi', 'FranÃ§a': 'fr',
    'GabÃ£o': 'ga', 'GÃ¢mbia': 'gm', 'Gana': 'gh', 'GeÃ³rgia': 'ge',
    'Granada': 'gd', 'GrÃ©cia': 'gr', 'Guatemala': 'gt', 'Guiana': 'gy',
    'GuinÃ©': 'gn', 'GuinÃ©-Bissau': 'gw', 'GuinÃ© Equatorial': 'gq', 'Haiti': 'ht',
    'Honduras': 'hn', 'Hungria': 'hu', 'IÃªmen': 'ye', 'Ãndia': 'in',
    'IndonÃ©sia': 'id', 'IrÃ£': 'ir', 'Iraque': 'iq', 'Irlanda': 'ie',
    'IslÃ¢ndia': 'is', 'Israel': 'il', 'ItÃ¡lia': 'it', 'Jamaica': 'jm',
    'JapÃ£o': 'jp', 'JordÃ¢nia': 'jo', 'KÃªnia': 'ke', 'Kiribati': 'ki',
    'Kosovo': 'xk', 'Kuwait': 'kw', 'Laos': 'la', 'Lesoto': 'ls',
    'LetÃ´nia': 'lv', 'LÃ­bano': 'lb', 'LibÃ©ria': 'lr', 'LÃ­bia': 'ly',
    'Liechtenstein': 'li', 'LituÃ¢nia': 'lt', 'Luxemburgo': 'lu', 'MacedÃ´nia do Norte': 'mk',
    'Madagascar': 'mg', 'MalÃ¡sia': 'my', 'Malawi': 'mw', 'Maldivas': 'mv',
    'Mali': 'ml', 'Malta': 'mt', 'Marrocos': 'ma', 'MaurÃ­cio': 'mu',
    'MauritÃ¢nia': 'mr', 'MÃ©xico': 'mx', 'MicronÃ©sia': 'fm', 'MoÃ§ambique': 'mz',
    'MoldÃ¡via': 'md', 'MÃ´naco': 'mc', 'MongÃ³lia': 'mn', 'Montenegro': 'me',
    'Myanmar': 'mm', 'NamÃ­bia': 'na', 'Nauru': 'nr', 'Nepal': 'np',
    'NicarÃ¡gua': 'ni', 'NÃ­ger': 'ne', 'NigÃ©ria': 'ng', 'Noruega': 'no',
    'Nova ZelÃ¢ndia': 'nz', 'OmÃ£': 'om', 'PaÃ­ses Baixos': 'nl', 'Palau': 'pw',
    'Palestina': 'ps', 'PanamÃ¡': 'pa', 'Papua Nova GuinÃ©': 'pg', 'PaquistÃ£o': 'pk',
    'Paraguai': 'py', 'Peru': 'pe', 'PolÃ´nia': 'pl', 'Portugal': 'pt',
    'QuÃªnia': 'ke', 'QuirguistÃ£o': 'kg', 'Reino Unido': 'gb', 'RepÃºblica Centro-Africana': 'cf',
    'RepÃºblica DemocrÃ¡tica do Congo': 'cd', 'RepÃºblica Dominicana': 'do', 'RepÃºblica Tcheca': 'cz', 'RomÃªnia': 'ro',
    'Ruanda': 'rw', 'RÃºssia': 'ru', 'SalomÃ£o': 'sb', 'Samoa': 'ws',
    'San Marino': 'sm', 'Santa LÃºcia': 'lc', 'SÃ£o CristÃ³vÃ£o e NÃ©vis': 'kn', 'SÃ£o TomÃ© e PrÃ­ncipe': 'st',
    'SÃ£o Vicente e Granadinas': 'vc', 'Senegal': 'sn', 'Serra Leoa': 'sl', 'SÃ©rvia': 'rs',
    'Seychelles': 'sc', 'Singapura': 'sg', 'SÃ­ria': 'sy', 'SomÃ¡lia': 'so',
    'Sri Lanka': 'lk', 'SudÃ£o': 'sd', 'SudÃ£o do Sul': 'ss', 'SuÃ©cia': 'se',
    'SuÃ­Ã§a': 'ch', 'Suriname': 'sr', 'TailÃ¢ndia': 'th', 'TanzÃ¢nia': 'tz',
    'Timor-Leste': 'tl', 'Togo': 'tg', 'Tonga': 'to', 'Trinidad e Tobago': 'tt',
    'TunÃ­sia': 'tn', 'TurcomenistÃ£o': 'tm', 'Turquia': 'tr', 'Tuvalu': 'tv',
    'UcrÃ¢nia': 'ua', 'Uganda': 'ug', 'Uruguai': 'uy', 'UzbequistÃ£o': 'uz',
    'Vanuatu': 'vu', 'Vaticano': 'va', 'Venezuela': 've', 'VietnÃ£': 'vn',
    'ZÃ¢mbia': 'zm', 'ZimbÃ¡bue': 'zw',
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

const FALLBACK_FOUR = ['Portugal', 'Angola', 'Estados Unidos', 'JapÃ£o'];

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
    const [cepNote, setCepNote] = useState('');
    const [addressLockedByCep, setAddressLockedByCep] = useState(false);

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

        setCepLoading(true);
        try {
            const res = await fetch(`https://viacep.com.br/ws/${digits}/json/`);
            const data = await res.json();
            if (data.erro) {
                setCepError('CEP nÃ£o encontrado');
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
                setCepNote('EndereÃ§o preenchido via CEP â€” edite o CEP para alterar');
            }
        } catch {
            setCepError('Erro ao buscar CEP');
            setAddressLockedByCep(false);
        } finally {
            setCepLoading(false);
        }
    };

    const handleZipBlur = async () => {
        const isBrazil = !formData.country || formData.country === 'Brasil';
        if (isBrazil || !formData.zipCode) return;

        const countryCode = COUNTRY_CODES[formData.country];
        if (!countryCode) {
            setCepNote('Busca automÃ¡tica nÃ£o disponÃ­vel para este paÃ­s â€” preencha manualmente');
            return;
        }

        setCepLoading(true);
        setCepError('');
        setCepNote('');
        try {
            const result = (await lookupNominatim(formData.zipCode, countryCode))
                ?? (await lookupZippopotam(formData.zipCode, countryCode));

            if (!result) {
                setCepError('CÃ³digo postal nÃ£o encontrado â€” preencha manualmente');
            } else {
                setFormData(prev => ({ ...prev, city: result.city, state: result.state }));
                setFormErrors(prev => ({ ...prev, city: undefined, state: undefined, zipCode: undefined }));
                setCepNote(`Cidade e estado preenchidos via ${result.source} â€” insira o logradouro manualmente`);
            }
        } catch {
            setCepError('Erro ao buscar cÃ³digo postal');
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

    // CÃ¡lculos do Resumo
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

                        {/* SeÃ§Ã£o 1: Dados Pessoais */}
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

                        {/* SeÃ§Ã£o 2: EndereÃ§o */}
                        <div>
                            <h3 className="text-gray-700 mb-4">EndereÃ§o</h3>
                            {/* CEP primeiro â€” auto-preenche os demais campos via ViaCEP */}
                            <div className="grid grid-cols-3 gap-4">
                                <div className="col-span-2">
                                    <FloatingLabelCombobox
                                        label="PaÃ­s"
                                        value={formData.country}
                                        onChange={handleCountryChange}
                                        options={COUNTRIES}
                                        priorityOptions={priorityCountries}
                                    />
                                </div>
                                <div>
                                    <FloatingLabelInput
                                        label={formData.country && formData.country !== 'Brasil' ? 'CÃ³digo Postal' : 'CEP'}
                                        type="text"
                                        value={formData.zipCode}
                                        onChange={(e) => handleCepChange(e.target.value)}
                                        onBlur={handleZipBlur}
                                        required
                                        error={formErrors.zipCode}
                                        placeholder={!formData.country || formData.country === 'Brasil' ? '00000-000' : ''}
                                    />
                                    {cepLoading && (
                                        <p className="text-xs text-blue-500 mt-1 ml-1">Buscando endereÃ§oâ€¦</p>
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
                                        label="EndereÃ§o (Logradouro)"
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
                                    label="NÃºmero"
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

                        {/* SeÃ§Ã£o 3: Dados da Compra Original */}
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
                                    label="NÃºmero de Parcelas Originais"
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

                        {/* SeÃ§Ã£o 4: InadimplÃªncia */}
                        <div>
                            <h3 className="text-gray-700 mb-4">InadimplÃªncia</h3>
                            <div className="grid grid-cols-3 gap-4">
                                <FloatingLabelInput
                                    label="Data de InÃ­cio da InadimplÃªncia"
                                    type="date"
                                    value={formData.defaultStartDate}
                                    onChange={(e) => setField('defaultStartDate', e.target.value)}
                                    max={new Date().toISOString().split('T')[0]}
                                    required
                                    error={formErrors.defaultStartDate}
                                />
                                <FloatingLabelInput
                                    label="NÃºmero de Parcelas Pagas"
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

                        {/* SeÃ§Ã£o 5: Resumo (Apenas Leitura) */}
                        <div className="bg-gray-50 rounded-lg p-6 border-2 border-gray-200">
                            <h3 className="text-gray-700 mb-4">Resumo</h3>
                            <div className="grid grid-cols-3 gap-6">
                                <div>
                                    <label className="text-gray-600 text-sm block mb-1">Valor Total da DÃ­vida Calculado</label>
                                    <div className="text-gray-900 text-lg font-semibold">{formatCurrency(totalDebt)}</div>
                                </div>
                                <div>
                                    <label className="text-gray-600 text-sm block mb-1">NÃºmero de Parcelas Pendentes</label>
                                    <div className="text-gray-900 text-lg font-semibold">{pendingInstallments} parcelas</div>
                                </div>
                                <div>
                                    <label className="text-gray-600 text-sm block mb-1">Dias em Atraso</label>
                                    <div className="text-gray-900 text-lg font-semibold">{daysOverdue} dias</div>
                                </div>
                            </div>
                            <div className="mt-4 pt-4 border-t border-gray-300">
                                <p className="text-sm text-gray-600">
                                    <strong>CÃ¡lculo:</strong> Valor Original ({formatCurrency(originalAmount)}) + Juros ({formatCurrency(interest)}) + Multas ({formatCurrency(penaltiesNum)}) - Pago ({formatCurrency(paidAmount)})
                                </p>
                            </div>
                        </div>

                        {/* BotÃµes de AÃ§Ã£o */}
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
