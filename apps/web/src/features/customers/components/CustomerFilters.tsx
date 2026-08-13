'use client';

import { Filter, FilterX } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { FloatingLabelSelect } from '@/components/ui/FloatingLabelInput';
import { FloatingLabelCurrencyInput } from '@/components/ui/CurrencyInput';
import { MultiSelect } from '@/components/ui/MultiSelect';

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
// 'acordado' deixou de existir no status derivado de Customer (agora vem só
// do agregado FinancialTitle/Installment) — negociações "acordadas" são um
// conceito de Negotiation.status, filtrado na tela de negociações.
const STATUS_OPTIONS = [
    { value: 'ativo', label: 'Inadimplente' },
    { value: 'em_negociacao', label: 'Em Negociação' },
    { value: 'quitado', label: 'Adimplente' },
];

export interface AdvancedFilters {
    status: string[];
    tags: string[];
    countries: string[];
    cities: string[];
    states: string[];
    products: string[];
    periodoInadimplencia: string;
    valorMin: string;
    valorMax: string;
    dataInicio: string;
    dataFim: string;
    // Somente clientes com parcela vencida (oldestOverdueDueDate != null).
    somenteVencidos: boolean;
}

interface CustomerFiltersProps {
    searchTerm: string;
    onSearchChange: (term: string) => void;
    advancedFilters: AdvancedFilters;
    onAdvancedFiltersChange: (filters: AdvancedFilters) => void;
    showAdvancedFilters: boolean;
    onToggleAdvancedFilters: () => void;
    onClearFilters: () => void;
    hasActiveFilters: boolean;
    productOptions: string[];
    cityOptions: string[];
    stateOptions: string[];
}

export function CustomerFilters({
    searchTerm,
    onSearchChange,
    advancedFilters,
    onAdvancedFiltersChange,
    showAdvancedFilters,
    onToggleAdvancedFilters,
    onClearFilters,
    hasActiveFilters,
    productOptions,
    cityOptions,
    stateOptions,
}: CustomerFiltersProps) {
    const setFilter = <K extends keyof AdvancedFilters>(key: K, value: AdvancedFilters[K]) => {
        onAdvancedFiltersChange({ ...advancedFilters, [key]: value });
    };

    return (
        <div className="bg-white rounded-lg border-2 border-gray-300 mb-6">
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
                        {/* Row 1: Status, País, Etiqueta, Produto */}
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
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
                                label="País"
                                options={COUNTRIES}
                                selectedValues={advancedFilters.countries}
                                onChange={(values) => setFilter('countries', values)}
                                placeholder="Todos os países"
                                searchable
                            />
                            <MultiSelect
                                label="Etiqueta"
                                options={TAGS}
                                selectedValues={advancedFilters.tags}
                                onChange={(values) => setFilter('tags', values)}
                                placeholder="Todas as etiquetas"
                            />
                            <MultiSelect
                                label="Produto"
                                options={productOptions}
                                selectedValues={advancedFilters.products}
                                onChange={(values) => setFilter('products', values)}
                                placeholder="Todos os produtos"
                                searchable
                            />
                        </div>

                        {/* Row 1.5: Cidade, Estado */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <MultiSelect
                                label="Cidade"
                                options={cityOptions}
                                selectedValues={advancedFilters.cities}
                                onChange={(values) => setFilter('cities', values)}
                                placeholder="Todas as cidades"
                                searchable
                            />
                            <MultiSelect
                                label="Estado"
                                options={stateOptions}
                                selectedValues={advancedFilters.states}
                                onChange={(values) => setFilter('states', values)}
                                placeholder="Todos os estados"
                                searchable
                            />
                        </div>

                        {/* Row 2: Período de Inadimplência, Faixa de Valor — filtragem é
                            automática a cada mudança de estado, sem botão "Aplicar" (ver
                            onAdvancedFiltersChange no componente pai). */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <FloatingLabelSelect
                                label="Período de Inadimplência"
                                value={advancedFilters.periodoInadimplencia}
                                onChange={(e) => setFilter('periodoInadimplencia', e.target.value)}
                            >
                                <option value="">Padrão</option>
                                <option value="recente">Mais recente ao mais antigo</option>
                                <option value="antigo">Mais antigo ao mais recente</option>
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
                        </div>

                        {/* Row 3: toggles */}
                        <label className="flex items-center gap-2 cursor-pointer w-fit">
                            <input
                                type="checkbox"
                                checked={advancedFilters.somenteVencidos}
                                onChange={(e) => setFilter('somenteVencidos', e.target.checked)}
                                className="w-4 h-4 accent-[#0066ff] cursor-pointer"
                            />
                            <span className="text-sm text-gray-700">Somente vencidos (com parcela em atraso)</span>
                        </label>
                    </div>
                </div>
            )}
        </div>
    );
}
