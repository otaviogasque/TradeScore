'use client';

import { Search, Filter, FilterX } from 'lucide-react';
import { FloatingLabelCurrencyInput } from '@/components/ui/CurrencyInput';
import { MultiSelect } from '@/components/ui/MultiSelect';
import { Button } from '@/components/ui/Button';
import { DateRangePicker } from '@/components/ui/DateRangePicker';

export interface AdvancedFilters {
    status: string[];
    dataInicio: string;
    dataFim: string;
    valorMin: string;
    valorMax: string;
    produtos: string[];
    paymentMethods: string[];
}

interface NegotiationFiltersProps {
    searchTerm: string;
    onSearchChange: (value: string) => void;
    showAdvancedFilters: boolean;
    onToggleAdvancedFilters: () => void;
    advancedFilters: AdvancedFilters;
    onAdvancedFiltersChange: (filters: AdvancedFilters) => void;
    onApplyFilters: () => void;
    onClearFilters: () => void;
}

const STATUS_OPTIONS = ['Pendente', 'Em Andamento', 'Acordado', 'Cancelado', 'Concluído'];
const PRODUCT_OPTIONS = ['Tribo', 'Aldeia', 'Upgrade'];

export function NegotiationFilters({
    searchTerm,
    onSearchChange,
    showAdvancedFilters,
    onToggleAdvancedFilters,
    advancedFilters,
    onAdvancedFiltersChange,
    onApplyFilters,
    onClearFilters,
}: NegotiationFiltersProps) {
    const hasActiveFilters =
        !!searchTerm ||
        advancedFilters.status.length > 0 ||
        advancedFilters.produtos.length > 0 ||
        !!advancedFilters.valorMin ||
        !!advancedFilters.valorMax ||
        !!advancedFilters.dataInicio ||
        !!advancedFilters.dataFim;

    return (
        <div className="bg-white rounded-lg shadow mb-6">
            <div className="p-6">
                <div className="flex items-center gap-3">
                    <div className="flex-1">
                        <div className="relative">
                            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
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
                    >
                        Filtros Avançados
                    </Button>
                    <button
                        onClick={() => { onSearchChange(''); onClearFilters(); }}
                        disabled={!hasActiveFilters}
                        className="p-2.5 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-gray-600"
                        title="Limpar todos os filtros"
                    >
                        <FilterX className="w-5 h-5" />
                    </button>
                </div>
            </div>

            {showAdvancedFilters && (
                <div className="p-6 border-t border-gray-200">
                    <h3 className="text-gray-900 mb-4">Filtros Avançados</h3>
                    <div className="space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                            <MultiSelect
                                label="Status"
                                options={STATUS_OPTIONS}
                                selectedValues={advancedFilters.status}
                                onChange={(values) => onAdvancedFiltersChange({ ...advancedFilters, status: values })}
                                placeholder="Todos os status"
                            />
                            <MultiSelect
                                label="Produto"
                                options={PRODUCT_OPTIONS}
                                selectedValues={advancedFilters.produtos}
                                onChange={(values) => onAdvancedFiltersChange({ ...advancedFilters, produtos: values })}
                                placeholder="Todos os produtos"
                            />
                            <DateRangePicker
                                label="Data de Negociação"
                                startDate={advancedFilters.dataInicio}
                                endDate={advancedFilters.dataFim}
                                onStartDateChange={(date) => onAdvancedFiltersChange({ ...advancedFilters, dataInicio: date })}
                                onEndDateChange={(date) => onAdvancedFiltersChange({ ...advancedFilters, dataFim: date })}
                            />
                        </div>
                        <div className="grid grid-cols-3 gap-4">
                            <FloatingLabelCurrencyInput
                                label="Valor Mínimo"
                                value={advancedFilters.valorMin}
                                onChange={(value) => onAdvancedFiltersChange({ ...advancedFilters, valorMin: value })}
                            />
                            <FloatingLabelCurrencyInput
                                label="Valor Máximo"
                                value={advancedFilters.valorMax}
                                onChange={(value) => onAdvancedFiltersChange({ ...advancedFilters, valorMax: value })}
                            />
                        </div>
                    </div>
                    <div className="flex justify-end gap-3 mt-6">
                        <Button variant="ghost" onClick={onClearFilters}>Limpar Filtros Avançados</Button>
                        <Button variant="primary" onClick={onApplyFilters}>Aplicar Filtros</Button>
                    </div>
                </div>
            )}
        </div>
    );
}
