'use client';

import { Filter, FilterX } from 'lucide-react';
import { IconButton } from '@/components/ui/IconButton';
import { Button } from '@/components/ui/Button';
import { COUNTRIES } from '@/lib/constants/countries';
import { FloatingLabelSelect } from '@/components/ui/FloatingLabelInput';
import { FloatingLabelCurrencyInput } from '@/components/ui/CurrencyInput';
import { DateRangePicker } from '@/components/ui/DateRangePicker';
import { MultiSelect } from '@/components/ui/MultiSelect';
import { Modal, ModalFooter } from '@/components/ui/Modal';

// 'Blacklist' saiu daqui em 17/08/2026: virou campo próprio no cliente
// (blacklistedAt/blacklistReason) com bloqueio de negociação e cobrança, e tem
// controle dedicado no fim deste modal. Deixar as duas coisas com o mesmo nome
// significaria dois filtros diferentes chamados "Blacklist", um deles inerte.
// As duas etiquetas que sobraram comparam contra Customer.tag (texto livre), que
// nenhuma tela do sistema escreve — permanecem sem efeito prático.
const TAGS = ['A pagar', 'Recente'];

// Filtro de blacklist: três estados, e o padrão é mostrar tudo para ninguém
// perder cliente de vista sem ter pedido.
const BLACKLIST_OPTIONS = [
    { value: '', label: 'Todos (na blacklist ou não)' },
    { value: 'ocultar', label: 'Ocultar quem está na blacklist' },
    { value: 'somente', label: 'Somente quem está na blacklist' },
];

// Dívida cobrada por Provi, TMB ou Hotmart não é carteira da cobrança (decisão
// de 05/10/2026). O padrão OCULTA quem só deve à plataforma — o contrário da
// blacklist, de propósito: aqui a lista de trabalho tem de vir limpa. Quem deve
// à TradeStars e também à plataforma aparece sempre, com selo.
const PLATFORM_OPTIONS = [
    { value: 'ocultar', label: 'Ocultar quem só deve à plataforma' },
    { value: 'mostrar', label: 'Mostrar todos' },
    { value: 'somente', label: 'Somente dívida de plataforma' },
];
// 'acordado' deixou de existir no status derivado de Customer (agora vem só
// do agregado FinancialTitle/Installment) — negociações "acordadas" são um
// conceito de Negotiation.status, filtrado na tela de negociações.
const STATUS_OPTIONS = [
    { value: 'ativo', label: 'Inadimplente' },
    { value: 'em_negociacao', label: 'Em Negociação' },
    { value: 'em_dia', label: 'Em dia' },
    { value: 'quitado', label: 'Adimplente' },
];

export interface AdvancedFilters {
    status: string[];
    tags: string[];
    countries: string[];
    cities: string[];
    states: string[];
    // Opções escolhidas no filtro "Produto" ("0523 Mem (Tribo)" — ver productOptions).
    products: string[];
    // NÃO é filtro: ordena a lista por oldestOverdueDueDate ("recente"/"antigo").
    // O filtro por período são dataInicio/dataFim abaixo.
    periodoInadimplencia: string;
    valorMin: string;
    valorMax: string;
    // Período de inadimplência: intervalo comparado contra oldestOverdueDueDate.
    dataInicio: string;
    dataFim: string;
    // Somente clientes com parcela vencida (oldestOverdueDueDate != null).
    somenteVencidos: boolean;
    // '' (todos), 'ocultar' ou 'somente' — compara contra blacklistedAt.
    blacklist: string;
    // 'ocultar' (padrão), 'mostrar' ou 'somente' — Provi, TMB, Hotmart.
    platform: string;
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
    cityOptions: string[];
    stateOptions: string[];
    productOptions: string[];
    /** Status que a tela oferece no filtro (padrão: todos). A Antecipação só lista Em dia e Em Negociação. */
    statusValues?: string[];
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
    cityOptions,
    stateOptions,
    productOptions,
    statusValues,
}: CustomerFiltersProps) {
    const statusOptions = statusValues ? STATUS_OPTIONS.filter(s => statusValues.includes(s.value)) : STATUS_OPTIONS;
    const setFilter = <K extends keyof AdvancedFilters>(key: K, value: AdvancedFilters[K]) => {
        onAdvancedFiltersChange({ ...advancedFilters, [key]: value });
    };

    // Sem card próprio: este bloco é entregue como `toolbar` do TableFrame, dentro
    // do MESMO card da tabela. Com a tela de altura travada, um card separado aqui
    // roubaria altura da lista — e o painel de filtros, quando expandia inline,
    // esmagava a tabela até sobrar quase nada. Por isso os avançados agora abrem
    // num <Modal>: a tela continua fixa e quem se mexe é o modal.
    return (
        <>
            <div className="p-4">
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                    <div className="flex-1">
                        <div className="relative">
                            <svg className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-text-secondary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                            </svg>
                            <input
                                type="text"
                                value={searchTerm}
                                onChange={(e) => onSearchChange(e.target.value)}
                                placeholder="Buscar por nome, e-mail, telefone ou CPF..."
                                className="w-full h-12 pl-12 pr-4 border-2 border-light-400 rounded-sm bg-white text-text-primary placeholder-text-secondary focus:outline-none focus:border-[#0066ff] transition-colors"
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
                    {/* Ativo = há filtro para limpar (token set "07"): fundo preto, ícone branco. */}
                    <IconButton
                        icon={FilterX}
                        active={hasActiveFilters}
                        disabled={!hasActiveFilters}
                        onClick={onClearFilters}
                        label="Limpar Filtros"
                    />
                </div>
            </div>

            <Modal
                isOpen={showAdvancedFilters}
                onClose={onToggleAdvancedFilters}
                title="Filtros Avançados"
                size="xl"
                // Espaço para o calendário do Período de Inadimplência abrir inteiro
                // (~400px abaixo do campo); antes ficava cortado na área de rolagem.
                contentMinHeight="min(620px, 75vh)"
                footer={
                    <ModalFooter>
                        <Button variant="outline" onClick={onClearFilters} disabled={!hasActiveFilters}>
                            Limpar Filtros
                        </Button>
                        <Button variant="primary" onClick={onToggleAdvancedFilters}>
                            Ver Resultados
                        </Button>
                    </ModalFooter>
                }
            >
                {/* A filtragem continua reativa a cada mudança — não há "Aplicar".
                    "Ver Resultados" só fecha o modal. */}
                <div className="space-y-4">
                        {/* Row 1: Status, País, Etiqueta, Produto */}
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                            <MultiSelect
                                label="Status"
                                options={statusOptions.map(s => s.label)}
                                selectedValues={advancedFilters.status.map(s => {
                                    const found = statusOptions.find(opt => opt.value === s);
                                    return found ? found.label : s;
                                })}
                                onChange={(values) => {
                                    const statusValues = values.map(v => {
                                        const found = statusOptions.find(opt => opt.label === v);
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
                            {/* Produto com a unidade da dívida entre parênteses — "0523 Mem
                                (Tribo)". Grafias repetidas viram uma opção só (ver
                                productOptions em Customers.tsx). */}
                            <MultiSelect
                                label="Produto"
                                options={productOptions}
                                selectedValues={advancedFilters.products}
                                onChange={(values) => setFilter('products', values)}
                                placeholder="Todos os produtos"
                                searchable
                            />
                        </div>

                        {/* Row 1.5: Cidade, Estado, Blacklist, Plataforma */}
                        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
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
                            {/* Campo próprio, não etiqueta: blacklist é estado do cliente
                                com efeito real (bloqueia negociação e cobrança), e a
                                operação precisa tanto tirar esses alunos da fila de
                                trabalho quanto listar só eles para revisar. */}
                            <FloatingLabelSelect
                                label="Blacklist"
                                value={advancedFilters.blacklist}
                                onChange={(e) => setFilter('blacklist', e.target.value)}
                            >
                                {BLACKLIST_OPTIONS.map(opt => (
                                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                                ))}
                            </FloatingLabelSelect>
                            <FloatingLabelSelect
                                label="Plataforma (Provi, TMB, Hotmart)"
                                value={advancedFilters.platform}
                                onChange={(e) => setFilter('platform', e.target.value)}
                            >
                                {PLATFORM_OPTIONS.map(opt => (
                                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                                ))}
                            </FloatingLabelSelect>
                        </div>

                        {/* Row 2: Período de Inadimplência, Faixa de Valor — filtragem é
                            automática a cada mudança de estado, sem botão "Aplicar" (ver
                            onAdvancedFiltersChange no componente pai). */}
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            {/* Calendário de período, ligado a dataInicio/dataFim. Esses dois
                                campos JÁ eram usados na filtragem (comparam contra
                                oldestOverdueDueDate em Customers.tsx) mas nunca tiveram
                                interface — ficavam sempre vazios, então o filtro por data
                                era inalcançável.
                                Antes, este slot tinha um <select> rotulado "Período de
                                Inadimplência" que na verdade só ORDENAVA a lista. Esse
                                controle continua existindo ao lado, agora com o nome certo. */}
                            <DateRangePicker
                                label="Período de Inadimplência"
                                startDate={advancedFilters.dataInicio}
                                endDate={advancedFilters.dataFim}
                                onStartDateChange={(date) => setFilter('dataInicio', date)}
                                onEndDateChange={(date) => setFilter('dataFim', date)}
                            />

                            <FloatingLabelSelect
                                label="Ordenar por Vencimento"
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
                            <span className="text-body-md text-text-primary">Somente vencidos (com parcela em atraso)</span>
                        </label>
                </div>
            </Modal>
        </>
    );
}
