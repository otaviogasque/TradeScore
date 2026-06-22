'use client';

import { useState, useMemo, useEffect } from 'react';
import { User, Negotiation, Debtor } from '@/types';
import { negotiationsService } from '@/features/negotiations/services/negotiations.service';
import { debtorsService } from '@/features/debtors/services/debtors.service';
import { auditService } from '@/features/audit/services/audit.service';
import { canExportFromModule } from '@/lib/utils/permissions';
import { formatCurrency, formatDate, formatCPFCNPJ, formatPhone } from '@/lib/utils/formatters';
import { Download, Plus } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { NegotiationFilters, AdvancedFilters } from './NegotiationFilters';
import { NegotiationTable } from './NegotiationTable';

interface NegotiationsProps {
    currentUser: User;
    onViewDebtor: (debtorId: string) => void;
    onViewPaymentLinks?: (debtorId: string) => void;
    onCreateNegotiation?: () => void;
}

const EMPTY_FILTERS: AdvancedFilters = {
    status: [],
    dataInicio: '',
    dataFim: '',
    valorMin: '',
    valorMax: '',
    produtos: [],
    paymentMethods: [],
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

export function Negotiations({ currentUser, onViewDebtor, onViewPaymentLinks, onCreateNegotiation }: NegotiationsProps) {
    const [negotiations, setNegotiationsState] = useState<Negotiation[]>([]);
    const [debtors, setDebtorsState] = useState<Debtor[]>([]);

    useEffect(() => {
        negotiationsService.list().then(data => setNegotiationsState(data)).catch(() => {});
        debtorsService.list().then(data => setDebtorsState(data)).catch(() => {});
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
                const debtor = debtors.find(d => d.id === neg.debtorId);
                if (!debtor) return false;
                return (
                    debtor.name.toLowerCase().includes(term) ||
                    (debtor.email ?? '').toLowerCase().includes(term) ||
                    (debtor.phone ?? '').includes(searchTerm) ||
                    (debtor.cpfCnpj ?? '').includes(searchTerm)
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
            filtered = filtered.filter(neg => neg.originalAmount >= min);
        }

        if (advancedFilters.valorMax) {
            const max = parseFloat(advancedFilters.valorMax);
            filtered = filtered.filter(neg => neg.originalAmount <= max);
        }

        if (advancedFilters.produtos.length > 0) {
            filtered = filtered.filter(neg => {
                const debtor = debtors.find(d => d.id === neg.debtorId);
                return debtor && debtor.product && advancedFilters.produtos.includes(debtor.product);
            });
        }

        filtered.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        return filtered;
    }, [negotiations, searchTerm, advancedFilters, debtors]);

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
            'Status', 'Data de Negociação', 'Nome do Aluno', 'Email', 'Telefone',
            'CPF/CNPJ', 'Produto', 'Valor Original', 'Valor Negociado', 'Desconto',
            'Valor Recuperado', 'Saldo Remanescente', 'Percentual Pago', 'Parcelas', 'Criado Por',
        ];

        const rows = filteredNegotiations.map(neg => {
            const debtor = debtors.find(d => d.id === neg.debtorId);
            const valorRecuperado = neg.amountRecovered || 0;
            const saldoRemanescente = neg.remainingBalance || (neg.proposedAmount - valorRecuperado);
            const percentualPago = neg.proposedAmount > 0 ? (valorRecuperado / neg.proposedAmount) * 100 : 0;
            return [
                STATUS_VALUE_TO_LABEL[neg.status] || neg.status,
                formatDate(neg.createdAt),
                debtor?.name || 'N/A',
                debtor?.email || 'N/A',
                debtor ? formatPhone(debtor.phone) : 'N/A',
                debtor ? formatCPFCNPJ(debtor.cpfCnpj) : 'N/A',
                debtor?.product || 'N/A',
                formatCurrency(neg.originalAmount),
                formatCurrency(neg.proposedAmount),
                formatCurrency(neg.discountAmount || 0),
                formatCurrency(valorRecuperado),
                formatCurrency(saldoRemanescente),
                `${percentualPago.toFixed(1)}%`,
                neg.installments,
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
            module: 'negociacoes',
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
                debtors={debtors}
                currentPage={currentPage}
                itemsPerPage={itemsPerPage}
                onPageChange={setCurrentPage}
                onItemsPerPageChange={(perPage) => { setItemsPerPage(perPage); setCurrentPage(1); }}
                onViewDebtor={onViewDebtor}
                onViewPaymentLinks={onViewPaymentLinks}
            />
        </div>
    );
}
