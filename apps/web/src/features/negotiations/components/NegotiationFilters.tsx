'use client';

import { Search, Filter, FilterX } from 'lucide-react';
import { IconButton } from '@/components/ui/IconButton';
import { FloatingLabelCurrencyInput } from '@/components/ui/CurrencyInput';
import { MultiSelect } from '@/components/ui/MultiSelect';
import { Button } from '@/components/ui/Button';
import { DateRangePicker } from '@/components/ui/DateRangePicker';
import { Modal, ModalFooter } from '@/components/ui/Modal';

export interface AdvancedFilters {
    status: string[];
    paymentMethods: string[];
    dataInicio: string;
    dataFim: string;
    valorMin: string;
    valorMax: string;
}

interface NegotiationFiltersProps {
    searchTerm: string;
    onSearchChange: (value: string) => void;
    showAdvancedFilters: boolean;
    onToggleAdvancedFilters: () => void;
    advancedFilters: AdvancedFilters;
    onAdvancedFiltersChange: (filters: AdvancedFilters) => void;
    onClearFilters: () => void;
    paymentMethodOptions: string[];
}

const STATUS_OPTIONS = ['Pendente', 'Em Andamento', 'Acordado', 'Cancelado', 'Concluído'];

export function NegotiationFilters({
    searchTerm,
    onSearchChange,
    showAdvancedFilters,
    onToggleAdvancedFilters,
    advancedFilters,
    onAdvancedFiltersChange,
    onClearFilters,
    paymentMethodOptions,
}: NegotiationFiltersProps) {
    const hasActiveFilters =
        !!searchTerm ||
        advancedFilters.status.length > 0 ||
        advancedFilters.paymentMethods.length > 0 ||
        !!advancedFilters.valorMin ||
        !!advancedFilters.valorMax ||
        !!advancedFilters.dataInicio ||
        !!advancedFilters.dataFim;

    // Sem card próprio: entregue como `toolbar` do TableFrame, dentro do mesmo card
    // da tabela. Os avançados abrem em <Modal> porque, com a tela de altura travada,
    // um painel que expande inline esmaga a lista. Mesmo padrão do CustomerFilters.
    return (
        <>
            <div className="p-4">
                <div className="flex items-center gap-3">
                    <div className="flex-1">
                        <div className="relative">
                            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-text-secondary" />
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
                    >
                        Filtros Avançados
                    </Button>
                    {/* Ativo = há filtro para limpar (token set "07"): fundo preto, ícone branco. */}
                    <IconButton
                        icon={FilterX}
                        active={hasActiveFilters}
                        disabled={!hasActiveFilters}
                        onClick={() => { onSearchChange(''); onClearFilters(); }}
                        label="Limpar todos os filtros"
                    />
                </div>
            </div>

            <Modal
                isOpen={showAdvancedFilters}
                onClose={onToggleAdvancedFilters}
                title="Filtros Avançados"
                size="xl"
                // Espaço para o calendário de período abrir inteiro
                // (~400px abaixo do campo); antes ficava cortado na área de rolagem.
                contentMinHeight="min(620px, 75vh)"
                footer={
                    <ModalFooter>
                        <Button variant="outline" onClick={onClearFilters}>Limpar Filtros</Button>
                        <Button variant="primary" onClick={onToggleAdvancedFilters}>Ver Resultados</Button>
                    </ModalFooter>
                }
            >
                    <div className="space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <MultiSelect
                                label="Status"
                                options={STATUS_OPTIONS}
                                selectedValues={advancedFilters.status}
                                onChange={(values) => onAdvancedFiltersChange({ ...advancedFilters, status: values })}
                                placeholder="Todos os status"
                            />
                            <DateRangePicker
                                label="Data de Negociação"
                                startDate={advancedFilters.dataInicio}
                                endDate={advancedFilters.dataFim}
                                onStartDateChange={(date) => onAdvancedFiltersChange({ ...advancedFilters, dataInicio: date })}
                                onEndDateChange={(date) => onAdvancedFiltersChange({ ...advancedFilters, dataFim: date })}
                            />
                            <MultiSelect
                                label="Forma de Pagamento"
                                options={paymentMethodOptions}
                                selectedValues={advancedFilters.paymentMethods}
                                onChange={(values) => onAdvancedFiltersChange({ ...advancedFilters, paymentMethods: values })}
                                placeholder="Todas as formas de pagamento"
                            />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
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
                    {/* Sem botão "Aplicar Filtros": a filtragem é reativa a cada
                        mudança de estado (ver o useMemo de filteredNegotiations).
                        "Ver Resultados" no rodapé do modal só fecha. */}
            </Modal>
        </>
    );
}
