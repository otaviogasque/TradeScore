'use client';

import { useState, useRef, useMemo } from 'react';
import { Customer } from '@/features/customers/types/customer.types';
import { User } from '@/features/users/types/user.types';
import { customersService } from '@/features/customers/services/customers.service';
import { financialTitlesService } from '@/features/customers/services/financial-titles.service';
import { formatCurrency } from '@/lib/utils/formatters';
import { auditService } from '@/features/audit/services/audit.service';
import { validateCustomerForm, CustomerFormErrors } from '@/features/customers/schemas/customer-schema';
import { toast } from 'sonner';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { FloatingLabelInput, FloatingLabelCombobox } from '@/components/ui/FloatingLabelInput';
import { FloatingLabelCurrencyInput } from '@/components/ui/CurrencyInput';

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

interface CustomerFormModalProps {
    editingCustomer: Customer | null;
    sellers: User[];
    existingCustomers?: Customer[];
    editingFromDetail?: boolean;
    onClose: () => void;
    onSuccess: () => void;
    onBackToDetail?: () => void;
}

function initFormData(customer: Customer | null) {
    if (!customer) {
        return {
            name: '', cpfCnpj: '', email: '', ddi: '', phone: '',
            address: '', number: '', complement: '',
            city: '', state: '', zipCode: '', country: '',
        };
    }
    return {
        name: customer.name,
        cpfCnpj: customer.cpfCnpj ?? '',
        email: customer.email ?? '',
        ddi: customer.ddi ?? '',
        phone: customer.phone ?? '',
        address: customer.address ?? '',
        number: '',
        complement: '',
        city: customer.city ?? '',
        state: customer.state ?? '',
        zipCode: customer.zipCode ?? '',
        country: customer.country ?? '',
    };
}

const FALLBACK_FOUR = ['Portugal', 'Angola', 'Estados Unidos', 'Japão'];

// Mesmo teto de sanidade usado em CustomerFinancialTitleModal — evita "valor
// infinito" no cadastro da dívida inicial de inadimplência.
const MAX_INITIAL_OPEN_AMOUNT = 100_000;

function getTopCountries(customers: Customer[]): string[] {
    const freq: Record<string, number> = {};
    for (const c of customers) {
        if (c.country && c.country !== 'Brasil') freq[c.country] = (freq[c.country] ?? 0) + 1;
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

export function CustomerFormModal({
    editingCustomer,
    existingCustomers = [],
    editingFromDetail = false,
    onClose,
    onSuccess,
    onBackToDetail,
}: CustomerFormModalProps) {
    const [formData, setFormData] = useState(initFormData(editingCustomer));
    const [formErrors, setFormErrors] = useState<CustomerFormErrors>({});
    const [isSubmitting, setIsSubmitting] = useState(false);
    // Não existe inadimplência futura — a parcela só é "vencida" se a data já
    // passou (ver CreateFinancialTitleUseCase, que decide OVERDUE/PENDING pela
    // data). Trava o calendário no dia de hoje e reforça no submit.
    const todayISO = new Date().toISOString().slice(0, 10);
    // Só na criação: um aluno só é inadimplente se tiver ao menos uma parcela
    // vencida, então capturamos a data de início da inadimplência + o valor em
    // aberto e criamos um título com uma parcela vencida nessa data.
    const isCreating = !editingCustomer;
    const [delinquencyDate, setDelinquencyDate] = useState('');
    const [initialOpenAmount, setInitialOpenAmount] = useState('');
    // "Produto" é o FinancialTitle.description (ver customer-summary.ts): é o que
    // alimenta productDescriptions e o filtro por Produto na listagem. Antes ia
    // fixo como 'Inadimplência inicial', então todo cliente criado por este
    // formulário nascia com o mesmo "produto" e o filtro era inútil.
    const [initialProduct, setInitialProduct] = useState('');
    const [delinquencyErrors, setDelinquencyErrors] = useState<{ date?: string; amount?: string; product?: string }>({});

    // Sugestões a partir do que já existe, para não fragmentar o filtro com
    // variações de digitação do mesmo produto. É <datalist>, não select: produto
    // não tem cadastro próprio, então texto novo continua permitido.
    const productSuggestions = useMemo(() => {
        const values = new Set<string>();
        existingCustomers.forEach(c => c.productDescriptions?.forEach(p => { if (p) values.add(p); }));
        return Array.from(values).sort((a, b) => a.localeCompare(b, 'pt-BR'));
    }, [existingCustomers]);
    const [cepLoading, setCepLoading] = useState(false);
    const [cepError, setCepError] = useState('');
    const [cepNote, setCepNote] = useState('');
    const [addressLockedByCep, setAddressLockedByCep] = useState(false);
    const cepAbortRef = useRef<AbortController | null>(null);

    const priorityCountries = ['Brasil', ...getTopCountries(existingCustomers)];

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

    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (isSubmitting) return;

        const errors = validateCustomerForm(formData as Record<string, string>);
        if (Object.keys(errors).length > 0) {
            setFormErrors(errors);
            return;
        }

        // Dados da inadimplência são obrigatórios na criação (não na edição).
        const parsedAmount = parseFloat(initialOpenAmount);
        if (isCreating) {
            const dErrors: { date?: string; amount?: string; product?: string } = {};
            if (!initialProduct.trim()) dErrors.product = 'Informe o produto';
            if (!delinquencyDate) dErrors.date = 'Informe a data de início da inadimplência';
            // `max` no input só trava o calendário — reforça aqui pro caso de
            // digitação manual da data (não existe inadimplência futura).
            else if (delinquencyDate > todayISO) dErrors.date = 'A data não pode ser no futuro';
            if (!initialOpenAmount || isNaN(parsedAmount) || parsedAmount <= 0) dErrors.amount = 'Informe o valor em aberto';
            else if (parsedAmount > MAX_INITIAL_OPEN_AMOUNT) dErrors.amount = 'Valor máximo: R$ 100.000,00';
            if (Object.keys(dErrors).length > 0) {
                setDelinquencyErrors(dErrors);
                return;
            }
        }
        setFormErrors({});
        setDelinquencyErrors({});
        setIsSubmitting(true);

        const payload = {
            name: formData.name,
            // O backend exige só dígitos (/^\d{11}$|^\d{14}$/) — a máscara visual
            // (123.456.789-01) precisa ser removida antes de enviar.
            cpfCnpj: formData.cpfCnpj ? formData.cpfCnpj.replace(/\D/g, '') : undefined,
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
        };

        try {
            if (editingCustomer) {
                await customersService.update(editingCustomer.id, payload);
                auditService.create({
                    action: 'Editar',
                    module: 'devedores',
                    entityId: editingCustomer.id,
                    details: `Editado inadimplente: ${formData.name}`,
                });
                toast.success(`Inadimplente ${formData.name} atualizado com sucesso`);
            } else {
                const newCustomer = await customersService.create(payload);
                // Cria a dívida inicial: um título com uma parcela vencida na data
                // de início da inadimplência — é o que faz o cliente aparecer como
                // inadimplente (openAmount/parcela vencida no read model).
                try {
                    await financialTitlesService.create({
                        customerId: newCustomer.id,
                        description: initialProduct.trim(),
                        totalInstallments: 1,
                        totalAmount: parsedAmount,
                        installments: [{ sequenceNumber: 1, dueDate: delinquencyDate, amount: parsedAmount }],
                    });
                } catch {
                    toast.error('Inadimplente criado, mas não foi possível registrar a dívida inicial. Adicione depois em "Nova Dívida".');
                }
                auditService.create({
                    action: 'Criar',
                    module: 'devedores',
                    entityId: newCustomer.id,
                    details: `Criado novo inadimplente: ${newCustomer.name} (produto ${initialProduct.trim()}, início ${delinquencyDate}, ${formatCurrency(parsedAmount)})`,
                });
                toast.success(`Inadimplente ${newCustomer.name} criado com sucesso`);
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
        if (editingFromDetail && editingCustomer && onBackToDetail) {
            onBackToDetail();
        } else {
            onClose();
        }
    };

    return (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
            <div className="bg-white rounded-sm shadow-xl max-w-5xl w-full max-h-[90vh] overflow-y-auto">
                <div className="p-6">
                    <h2 className="text-text-primary mb-6">
                        {editingCustomer ? 'Editar Inadimplente' : 'Criar Inadimplente'}
                    </h2>

                    {/* noValidate: a validação já é feita a dedo (validateCustomerForm/formErrors)
                        com mensagens em pt-BR — sem isso o navegador mostra seu próprio balão
                        de erro nativo (em inglês/genérico) antes do nosso, pro campo Email. */}
                    <form onSubmit={handleSubmit} className="space-y-6" noValidate>

                        {/* Seção 1: Dados Pessoais */}
                        <div>
                            <h3 className="text-text-primary mb-4">Dados Pessoais</h3>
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
                                            error={formErrors.phone}
                                        />
                                    </div>
                                </div>
                                <FloatingLabelInput
                                    label="CPF/CNPJ"
                                    type="text"
                                    value={formData.cpfCnpj}
                                    onChange={(e) => {
                                        // Backend aceita 11 dígitos (CPF) ou 14 (CNPJ) — detecta pelo
                                        // tamanho digitado e aplica a máscara correspondente.
                                        const digits = e.target.value.replace(/\D/g, '').slice(0, 14);
                                        let formatted = digits;
                                        if (digits.length > 11) {
                                            if (digits.length > 12) formatted = `${digits.slice(0,2)}.${digits.slice(2,5)}.${digits.slice(5,8)}/${digits.slice(8,12)}-${digits.slice(12)}`;
                                            else formatted = `${digits.slice(0,2)}.${digits.slice(2,5)}.${digits.slice(5,8)}/${digits.slice(8)}`;
                                        } else if (digits.length > 9) formatted = `${digits.slice(0,3)}.${digits.slice(3,6)}.${digits.slice(6,9)}-${digits.slice(9)}`;
                                        else if (digits.length > 6) formatted = `${digits.slice(0,3)}.${digits.slice(3,6)}.${digits.slice(6)}`;
                                        else if (digits.length > 3) formatted = `${digits.slice(0,3)}.${digits.slice(3)}`;
                                        setField('cpfCnpj', formatted);
                                    }}
                                    disabled={!!editingCustomer}
                                    error={formErrors.cpfCnpj}
                                />
                            </div>
                        </div>

                        {/* Seção Inadimplência — só na criação (um aluno só é
                            inadimplente se tiver ao menos uma parcela vencida). */}
                        {isCreating && (
                            <div>
                                <h3 className="text-text-primary mb-4">Dados da Inadimplência</h3>
                                <div className="grid grid-cols-2 gap-4">
                                    {/* Produto ocupa a linha inteira: nomes de curso/produto são
                                        longos e cortariam em meia coluna. */}
                                    <div className="col-span-2">
                                        <FloatingLabelInput
                                            label="Produto"
                                            value={initialProduct}
                                            onChange={(e) => { setInitialProduct(e.target.value); setDelinquencyErrors(prev => ({ ...prev, product: undefined })); }}
                                            required
                                            list="produtos-existentes"
                                            error={delinquencyErrors.product}
                                        />
                                        <datalist id="produtos-existentes">
                                            {productSuggestions.map(p => <option key={p} value={p} />)}
                                        </datalist>
                                    </div>
                                    <FloatingLabelInput
                                        label="Data de Início da Inadimplência"
                                        type="date"
                                        value={delinquencyDate}
                                        max={todayISO}
                                        onChange={(e) => { setDelinquencyDate(e.target.value); setDelinquencyErrors(prev => ({ ...prev, date: undefined })); }}
                                        required
                                        error={delinquencyErrors.date}
                                    />
                                    <FloatingLabelCurrencyInput
                                        label="Valor em Aberto"
                                        value={initialOpenAmount}
                                        onChange={(value) => { setInitialOpenAmount(value); setDelinquencyErrors(prev => ({ ...prev, amount: undefined })); }}
                                        required
                                        max={MAX_INITIAL_OPEN_AMOUNT}
                                        error={delinquencyErrors.amount}
                                    />
                                </div>
                                <p className="text-caption text-text-secondary mt-2">
                                    Cria uma dívida inicial com uma parcela vencida nessa data. Você pode detalhar/parcelar depois em &quot;Nova Dívida&quot;.
                                </p>
                            </div>
                        )}

                        {/* Seção 2: Endereço */}
                        <div>
                            <h3 className="text-text-primary mb-4">Endereço</h3>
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
                                        error={formErrors.zipCode}
                                        placeholder={!formData.country || formData.country === 'Brasil' ? '00000-000' : ''}
                                    />
                                    {cepLoading && (
                                        <p className="text-caption text-brand mt-1 ml-1">Buscando endereço…</p>
                                    )}
                                    {cepError && !cepLoading && (
                                        <p className="text-caption text-status-red mt-1 ml-1">{cepError}</p>
                                    )}
                                    {cepNote && !cepLoading && !cepError && (
                                        <p className="text-caption text-text-secondary mt-1 ml-1">{cepNote}</p>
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
                                    error={formErrors.city}
                                />
                                <FloatingLabelInput
                                    label="Estado"
                                    type="text"
                                    value={formData.state}
                                    onChange={(e) => setField('state', e.target.value)}
                                    error={formErrors.state}
                                />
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
