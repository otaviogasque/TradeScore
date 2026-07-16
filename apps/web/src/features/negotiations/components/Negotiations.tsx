'use client';

import { useState, useMemo, useEffect } from 'react';
import { User, Negotiation, Customer } from '@/types';
import { negotiationsService } from '@/features/negotiations/services/negotiations.service';
import { customersService } from '@/features/customers/services/customers.service';
import { auditService } from '@/features/audit/services/audit.service';
import { canExportFromModule } from '@/lib/utils/permissions';
import { formatCurrency, formatDate, formatCPFCNPJ, formatPhone } from '@/lib/utils/formatters';
import { Download, Plus } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { NegotiationFilters, AdvancedFilters } from './NegotiationFilters';
import { NegotiationTable } from './NegotiationTable';

interface NegotiationsProps {
    currentUser: User;
    onViewCustomer: (customerId: string) => void;
    onViewPaymentLinks?: (customerId: string) => void;
    onCreateNegotiation?: () => void;
}

const EMPTY_FILTERS: AdvancedFilters = {
    status: [],
    dataInicio: '',
    dataFim: '',
    valorMin: '',
    valorMax: '',
};

const STATUS_LABEL_TO_VALUE: Record<string, string> = {
    'Pendente': 'pendente',
    'Em Andamento': 'em_andamento',
    'Acordado': 'acordado',
    'Cancelado': 'cancelado',
    'Concluído': 'concluido',
};

const STATUS_VALUE_TO_LABEL: Record<string, string> = {
    pendente: 'Pendente',
    em_andamento: 'Em Andamento',
    acordado: 'Acordado',
    cancelado: 'Cancelado',
    concluido: 'Concluído',
};

export function Negotiations({ currentUser, onViewCustomer, onViewPaymentLinks, onCreateNegotiation }: NegotiationsProps) {
    const [negotiations, setNegotiationsState] = useState<Negotiation[]>([]);
    const [customers, setCustomersState] = useState<Customer[]>([]);

    useEffect(() => {
        negotiationsService.list().then(data => setNegotiationsState(data)).catch(() => {});
        customersService.list().then(data => setCustomersState(data)).catch(() => {});
    }, []);

    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage, setItemsPerPage] = useState(25);
    const [searchTerm, setSearchTerm] = useState('');
    const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
    const [advancedFilters, setAdvancedFilters] = useState<AdvancedFilters>(EMPTY_FILTERS);

    const filteredNegotiations = useMemo(() => {
        let filtered = [...negotiations];

        if (searchTerm) {
            const term = searchTerm.toLowerCase();
            filtered = filtered.filter(neg => {
                const customer = customers.find(c => c.id === neg.customerId);
                if (!customer) return false;
                return (
                    customer.name.toLowerCase().includes(term) ||
                    (customer.email ?? '').toLowerCase().includes(term) ||
                    (customer.phone ?? '').includes(searchTerm) ||
                    (customer.cpfCnpj ?? '').includes(searchTerm)
                );
            });
        }

        if (advancedFilters.status.length > 0) {
            const statusValues = advancedFilters.status.map(l => STATUS_LABEL_TO_VALUE[l] || l);
            filtered = filtered.filter(neg => statusValues.includes(neg.status));
        }

        if (advancedFilters.dataInicio) {
            filtered = filtered.filter(neg => neg.createdAt >= advancedFilters.dataInicio);
        }

        if (advancedFilters.dataFim) {
            filtered = filtered.filter(neg => neg.createdAt <= advancedFilters.dataFim);
        }

        if (advancedFilters.valorMin) {
            const min = parseFloat(advancedFilters.valorMin);
            filtered = filtered.filter(neg => (neg.originalAmount ?? 0) >= min);
        }

        if (advancedFilters.valorMax) {
            const max = parseFloat(advancedFilters.valorMax);
            filtered = filtered.filter(neg => (neg.originalAmount ?? 0) <= max);
        }

        filtered.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        return filtered;
    }, [negotiations, searchTerm, advancedFilters, customers]);

    const handleSearchChange = (value: string) => {
        setSearchTerm(value);
        setCurrentPage(1);
    };

    const handleApplyFilters = () => setCurrentPage(1);

    const handleClearFilters = () => {
        setAdvancedFilters(EMPTY_FILTERS);
        setCurrentPage(1);
    };

    const handleExport = () => {
        if (!canExportFromModule(currentUser.role, 'negotiations')) {
            alert('Você não tem permissão para exportar dados de negociações.');
            return;
        }

        const headers = [
            'Status', 'Data de Negociação', 'Nome do Cliente', 'Email', 'Telefone',
            'CPF/CNPJ', 'Valor Original', 'Valor Negociado', 'Desconto',
            'Valor Recuperado', 'Saldo Remanescente', 'Percentual Pago', 'Parcelas', 'Criado Por',
        ];

        const rows = filteredNegotiations.map(neg => {
            const customer = customers.find(c => c.id === neg.customerId);
            const originalAmount = neg.originalAmount ?? 0;
            const proposedAmount = neg.proposedAmount ?? 0;
            const valorRecuperado = neg.amountRecovered || 0;
            const saldoRemanescente = neg.remainingBalance ?? (proposedAmount - valorRecuperado);
            const percentualPago = proposedAmount > 0 ? (valorRecuperado / proposedAmount) * 100 : 0;
            return [
                STATUS_VALUE_TO_LABEL[neg.status] || neg.status,
                formatDate(neg.createdAt),
                customer?.name || 'N/A',
                customer?.email || 'N/A',
                customer ? formatPhone(customer.phone ?? '') : 'N/A',
                customer ? formatCPFCNPJ(customer.cpfCnpj ?? '') : 'N/A',
                formatCurrency(originalAmount),
                formatCurrency(proposedAmount),
                formatCurrency(neg.discountAmount || 0),
                formatCurrency(valorRecuperado),
                formatCurrency(saldoRemanescente),
                `${percentualPago.toFixed(1)}%`,
                neg.plannedInstallments,
                neg.createdByName || 'N/A',
            ];
        });

        const csvContent = [
            headers.join(','),
            ...rows.map(row => row.map(cell => `"${cell}"`).join(',')),
        ].join('\n');

        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement('a');
        const url = URL.createObjectURL(blob);
        link.setAttribute('href', url);
        link.setAttribute('download', `negociacoes_${new Date().toISOString().split('T')[0]}.csv`);
        link.style.visibility = 'hidden';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);

        auditService.create({
            action: 'Exportar Negociações',
            module: 'negociações',
            details: `Exportadas ${filteredNegotiations.length} negociações`,
        });
    };

    return (
        <div className="p-8 bg-gray-50 min-h-screen">
            <div className="flex items-center justify-between mb-6">
                <div>
                    <h1 className="text-gray-900 text-[24px] font-semibold mb-2">Gestão de Negociações</h1>
                    <p className="text-gray-600">
                        {filteredNegotiations.length} negociação(ões) encontrada(s)
                    </p>
                </div>
                <div className="flex gap-3">
                    {canExportFromModule(currentUser.role, 'negotiations') && (
                        <Button variant="outline" size="md" icon={Download} onClick={handleExport}>
                            Exportar
                        </Button>
                    )}
                    {onCreateNegotiation && (
                        <Button variant="primary" size="md" icon={Plus} onClick={onCreateNegotiation}>
                            Nova Negociação
                        </Button>
                    )}
                </div>
            </div>

            <NegotiationFilters
                searchTerm={searchTerm}
                onSearchChange={handleSearchChange}
                showAdvancedFilters={showAdvancedFilters}
                onToggleAdvancedFilters={() => setShowAdvancedFilters(!showAdvancedFilters)}
                advancedFilters={advancedFilters}
                onAdvancedFiltersChange={setAdvancedFilters}
                onApplyFilters={handleApplyFilters}
                onClearFilters={handleClearFilters}
            />

            <NegotiationTable
                negotiations={filteredNegotiations}
                customers={customers}
                currentPage={currentPage}
                itemsPerPage={itemsPerPage}
                onPageChange={setCurrentPage}
                onItemsPerPageChange={(perPage) => { setItemsPerPage(perPage); setCurrentPage(1); }}
                onViewCustomer={onViewCustomer}
                onViewPaymentLinks={onViewPaymentLinks}
            />
        </div>
    );
}
