'use client';

import { Filter, FilterX } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { FloatingLabelSelect } from '@/components/ui/FloatingLabelInput';
import { FloatingLabelCurrencyInput } from '@/components/ui/CurrencyInput';
import { MultiSelect } from '@/components/ui/MultiSelect';

const PRODUCTS = ['Tribo', 'Aldeia', 'Upgrade'];
const PAYMENT_METHODS = ['Asaas', 'Boleto', 'Cartão de Crédito', 'PayPal', 'CC Recorrente', 'Meios Alternativos', 'Outros'];
const TAGS = ['A pagar', 'Recente', 'Blacklist'];
const COUNTRIES = [
    'Brasil',
    'Afeganistão', 'África do Sul', 'Albânia', 'Alemanha', 'Andorra', 'Angola', 'Antígua e Barbuda',
    'Arábia Saudita', 'Argélia', 'Argentina', 'Armênia', 'Austrália', 'Áustria', 'Azerbaijão',
    'Bahamas', 'Bangladesh', 'Barbados', 'Barein', 'Bélgica', 'Belize', 'Benin', 'Bielorrússia',
    'Bolívia', 'Bósnia e Herzegovina', 'Botsuana', 'Brunei', 'Bulgária', 'Burquina Fasso',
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
const STATUS_OPTIONS = [
    { value: 'ativo', label: 'Inadimplente' },
    { value: 'em_negociacao', label: 'Em Negociação' },
    { value: 'acordado', label: 'Parcialmente Pago' },
    { value: 'quitado', label: 'Adimplente' },
];

export interface AdvancedFilters {
    status: string[];
    produtos: string[];
    formasPagamento: string[];
    etiquetas: string[];
    paises: string[];
    ultimaAtualizacao: string;
    periodoInadimplencia: string;
    valorMin: string;
    valorMax: string;
    dataInicio: string;
    dataFim: string;
}

interface DebtorFiltersProps {
    searchTerm: string;
    onSearchChange: (term: string) => void;
    advancedFilters: AdvancedFilters;
    onAdvancedFiltersChange: (filters: AdvancedFilters) => void;
    showAdvancedFilters: boolean;
    onToggleAdvancedFilters: () => void;
    onClearFilters: () => void;
    hasActiveFilters: boolean;
}

export function DebtorFilters({
    searchTerm,
    onSearchChange,
    advancedFilters,
    onAdvancedFiltersChange,
    showAdvancedFilters,
    onToggleAdvancedFilters,
    onClearFilters,
    hasActiveFilters,
}: DebtorFiltersProps) {
    const setFilter = <K extends keyof AdvancedFilters>(key: K, value: AdvancedFilters[K]) => {
        onAdvancedFiltersChange({ ...advancedFilters, [key]: value });
    };

    return (
        <div className="bg-white rounded-lg shadow mb-6">
            {/* Search Bar */}
            <div className="p-4 md:p-6">
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                    <div className="flex-1">
                        <div className="relative">
                            <svg className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                            </svg>
                            <input
                                type="text"
                                value={searchTerm}
                                onChange={(e) => onSearchChange(e.target.value)}
                                placeholder="Buscar por nome, e-mail, telefone ou CPF..."
                                className="w-full h-12 pl-12 pr-4 border-2 border-gray-300 rounded-md bg-white text-gray-900 placeholder-gray-400 focus:outline-none focus:border-[#0066ff] transition-colors"
                            />
                        </div>
                    </div>
                    <Button
                        variant={showAdvancedFilters ? 'primary' : 'outline'}
                        icon={Filter}
                        onClick={onToggleAdvancedFilters}
                        className="whitespace-nowrap"
                    >
                        <span className="hidden sm:inline">Filtros Avançados</span>
                        <span className="sm:hidden">Filtros</span>
                    </Button>
                    <button
                        onClick={onClearFilters}
                        disabled={!hasActiveFilters}
                        className="p-2.5 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-gray-600"
                        title="Limpar Filtros"
                    >
                        <FilterX className="w-5 h-5" />
                    </button>
                </div>
            </div>

            {/* Advanced Filters - Collapsible */}
            {showAdvancedFilters && (
                <div className="px-6 pb-6 border-t border-gray-200 pt-6">
                    <h3 className="text-gray-900 mb-4">Filtros Avançados</h3>

                    <div className="space-y-4">
                        {/* Row 1: Status, Produto, Forma de Pagamento */}
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            <MultiSelect
                                label="Status"
                                options={STATUS_OPTIONS.map(s => s.label)}
                                selectedValues={advancedFilters.status.map(s => {
                                    const found = STATUS_OPTIONS.find(opt => opt.value === s);
                                    return found ? found.label : s;
                                })}
                                onChange={(values) => {
                                    const statusValues = values.map(v => {
                                        const found = STATUS_OPTIONS.find(opt => opt.label === v);
                                        return found ? found.value : v;
                                    });
                                    setFilter('status', statusValues);
                                }}
                                placeholder="Todos os status"
                            />
                            <MultiSelect
                                label="Produto"
                                options={PRODUCTS}
                                selectedValues={advancedFilters.produtos}
                                onChange={(values) => setFilter('produtos', values)}
                                placeholder="Todos os produtos"
                            />
                            <MultiSelect
                                label="Forma de Pagamento"
                                options={PAYMENT_METHODS}
                                selectedValues={advancedFilters.formasPagamento}
                                onChange={(values) => setFilter('formasPagamento', values)}
                                placeholder="Todas as formas"
                            />
                        </div>

                        {/* Row 2: País, Etiqueta, Última Atualização */}
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            <MultiSelect
                                label="País"
                                options={COUNTRIES}
                                selectedValues={advancedFilters.paises}
                                onChange={(values) => setFilter('paises', values)}
                                placeholder="Todos os países"
                                searchable
                            />
                            <MultiSelect
                                label="Etiqueta"
                                options={TAGS}
                                selectedValues={advancedFilters.etiquetas}
                                onChange={(values) => setFilter('etiquetas', values)}
                                placeholder="Todas as etiquetas"
                            />
                            <FloatingLabelSelect
                                label="Última Atualização"
                                value={advancedFilters.ultimaAtualizacao}
                                onChange={(e) => setFilter('ultimaAtualizacao', e.target.value)}
                            >
                                <option value="">Todos</option>
                                <option value="qualquer">Qualquer período</option>
                                <option value="15">Últimos 15 dias</option>
                                <option value="30">Últimos 30 dias</option>
                                <option value="60">Últimos 60 dias</option>
                                <option value="90">Últimos 90 dias</option>
                            </FloatingLabelSelect>
                        </div>

                        {/* Row 3: Período de Inadimplência, Faixa de Valor, Aplicar */}
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            <FloatingLabelSelect
                                label="Período de Inadimplência"
                                value={advancedFilters.periodoInadimplencia}
                                onChange={(e) => setFilter('periodoInadimplencia', e.target.value)}
                            >
                                <option value="">Todos</option>
                                <option value="30">1 mês</option>
                                <option value="90">3 meses</option>
                                <option value="180">6 meses</option>
                                <option value="365">1 ano</option>
                            </FloatingLabelSelect>

                            <div className="grid grid-cols-2 gap-2">
                                <FloatingLabelCurrencyInput
                                    label="Valor Mínimo"
                                    value={advancedFilters.valorMin}
                                    onChange={(value) => setFilter('valorMin', value)}
                                />
                                <FloatingLabelCurrencyInput
                                    label="Valor Máximo"
                                    value={advancedFilters.valorMax}
                                    onChange={(value) => setFilter('valorMax', value)}
                                />
                            </div>

                            <div className="flex items-end">
                                <Button
                                    variant="primary"
                                    icon={Filter}
                                    onClick={() => {/* parent re-filters on state change */}}
                                    className="w-full h-12"
                                >
                                    Aplicar Filtros
                                </Button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
