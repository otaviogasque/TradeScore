'use client';

import { useState, useMemo, useEffect } from 'react';
import { User, Negotiation, Debtor } from '@/types';
import { getNegotiations, getDebtors, fetchNegotiations, fetchDebtors, addActivityLog } from '@/utils/storage';
import { canExportFromModule } from '@/utils/permissions';
import { formatCurrency, formatDate, formatCPFCNPJ, formatPhone } from '@/utils/formatters';
import { Search, Download, Eye, ChevronLeft, ChevronRight, Filter, X, FilterX, Link, Plus } from 'lucide-react';
import { FloatingLabelInput, FloatingLabelSelect } from '@/components/ui/FloatingLabelInput';
import { FloatingLabelCurrencyInput } from '@/components/ui/CurrencyInput';
import { MultiSelect } from '@/components/ui/MultiSelect';
import { Button } from '@/components/ui/Button';
import { DateRangePicker } from '@/components/ui/DateRangePicker';

interface NegotiationsProps {
    currentUser: User;
    onViewDebtor: (debtorId: string) => void;
    onViewPaymentLinks?: (debtorId: string) => void;
    onCreateNegotiation?: () => void;
}

export function Negotiations({ currentUser, onViewDebtor, onViewPaymentLinks, onCreateNegotiation }: NegotiationsProps) {
    const [negotiations, setNegotiationsState] = useState<Negotiation[]>(getNegotiations());
    const [debtors, setDebtorsState] = useState<Debtor[]>(getDebtors());

    useEffect(() => {
        fetchNegotiations().then(data => setNegotiationsState(data)).catch(() => {});
        fetchDebtors().then(data => setDebtorsState(data)).catch(() => {});
    }, []);

    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage, setItemsPerPage] = useState(25);
    const [searchTerm, setSearchTerm] = useState('');
    const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
    const [advancedFilters, setAdvancedFilters] = useState({
        status: [] as string[],
        dataInicio: '',
        dataFim: '',
        valorMin: '',
        valorMax: '',
        produtos: [] as string[],
        paymentMethods: [] as string[],
    });

    const getDebtorInfo = (debtorId: string) => {
        return debtors.find(d => d.id === debtorId);
    };

    const calculateNegotiationValues = (negotiation: Negotiation) => {
        const valorOriginal = negotiation.originalAmount;
        const valorRecuperado = negotiation.amountRecovered || 0;
        const saldoRemanescente = negotiation.remainingBalance || (negotiation.proposedAmount - valorRecuperado);
        const percentualPago = negotiation.proposedAmount > 0
            ? (valorRecuperado / negotiation.proposedAmount) * 100
            : 0;

        return { valorOriginal, valorRecuperado, saldoRemanescente, percentualPago };
    };

    const getStatusInfo = (status: string) => {
        const statusMap = {
            rascunho: { label: 'Rascunho', color: 'bg-gray-100 text-gray-800' },
            em_negociacao: { label: 'Pendente', color: 'bg-yellow-100 text-yellow-800' },
            acordado: { label: 'Parcialmente Pago', color: 'bg-blue-100 text-blue-800' },
            concluido: { label: 'Finalizado', color: 'bg-green-100 text-green-800' },
        };
        return statusMap[status as keyof typeof statusMap] || { label: status, color: 'bg-gray-100 text-gray-800' };
    };

    const statusLabelToValue = (label: string): string => {
        const map: Record<string, string> = {
            'Rascunho': 'rascunho',
            'Pendente': 'em_negociacao',
            'Parcialmente Pago': 'acordado',
            'Finalizado': 'concluido',
        };
        return map[label] || label;
    };

    const filteredNegotiations = useMemo(() => {
        let filtered = [...negotiations];

        if (searchTerm) {
            filtered = filtered.filter(neg => {
                const debtor = getDebtorInfo(neg.debtorId);
                if (!debtor) return false;

                const matchNome = debtor.name.toLowerCase().includes(searchTerm.toLowerCase());
                const matchEmail = debtor.email.toLowerCase().includes(searchTerm.toLowerCase());
                const matchTelefone = debtor.phone.includes(searchTerm);
                const matchCpf = debtor.cpfCnpj.includes(searchTerm);

                return matchNome && matchEmail && matchTelefone && matchCpf;
            });
        }

        if (advancedFilters.status.length > 0) {
            const statusValues = advancedFilters.status.map(statusLabelToValue);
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
                const debtor = getDebtorInfo(neg.debtorId);
                return debtor && debtor.product && advancedFilters.produtos.includes(debtor.product);
            });
        }

        filtered.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

        return filtered;
    }, [negotiations, searchTerm, advancedFilters, debtors]);

    const totalPages = Math.ceil(filteredNegotiations.length / itemsPerPage);
    const startIndex = (currentPage - 1) * itemsPerPage;
    const endIndex = startIndex + itemsPerPage;
    const currentNegotiations = filteredNegotiations.slice(startIndex, endIndex);

    const handleSearch = () => setCurrentPage(1);
    const handleApplyFilters = () => setCurrentPage(1);

    const handleClearFilters = () => {
        setAdvancedFilters({
            status: [],
            dataInicio: '',
            dataFim: '',
            valorMin: '',
            valorMax: '',
            produtos: [],
            paymentMethods: [],
        });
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
            const debtor = getDebtorInfo(neg.debtorId);
            const values = calculateNegotiationValues(neg);
            const statusInfo = getStatusInfo(neg.status);

            return [
                statusInfo.label,
                formatDate(neg.createdAt),
                debtor?.name || 'N/A',
                debtor?.email || 'N/A',
                debtor ? formatPhone(debtor.phone) : 'N/A',
                debtor ? formatCPFCNPJ(debtor.cpfCnpj) : 'N/A',
                debtor?.product || 'N/A',
                formatCurrency(values.valorOriginal),
                formatCurrency(neg.proposedAmount),
                formatCurrency(neg.discountAmount || 0),
                formatCurrency(values.valorRecuperado),
                formatCurrency(values.saldoRemanescente),
                `${values.percentualPago.toFixed(1)}%`,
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

        addActivityLog({
            userId: currentUser.id,
            userName: currentUser.name,
            action: 'Exportar Negociações',
            module: 'negociacoes',
            details: `Exportadas ${filteredNegotiations.length} negociações`,
        });
    };

    const statusOptions = ['Rascunho', 'Pendente', 'Parcialmente Pago', 'Finalizado'];
    const productOptions = ['Tribo', 'Aldeia', 'Upgrade'];
    const paymentMethodOptions = ['Boleto/PIX', 'Cartão de Crédito', 'Transferência Bancária', 'Dinheiro'];

    return (
        <div className="p-8 bg-gray-50 min-h-screen">
            {/* Header */}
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

            {/* Filters Section */}
            <div className="bg-white rounded-lg shadow mb-6">
                <div className="p-6">
                    <div className="flex items-center gap-3">
                        <div className="flex-1">
                            <div className="relative">
                                <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                                <input
                                    type="text"
                                    value={searchTerm}
                                    onChange={(e) => {
                                        setSearchTerm(e.target.value);
                                        setCurrentPage(1);
                                    }}
                                    placeholder="Buscar por nome, e-mail, telefone ou CPF..."
                                    className="w-full h-12 pl-12 pr-4 border-2 border-gray-300 rounded-md bg-white text-gray-900 placeholder-gray-400 focus:outline-none focus:border-[#0066ff] transition-colors"
                                />
                            </div>
                        </div>
                        <Button
                            variant={showAdvancedFilters ? 'primary' : 'outline'}
                            icon={Filter}
                            onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
                        >
                            Filtros Avançados
                        </Button>
                        <button
                            onClick={() => { setSearchTerm(''); handleClearFilters(); }}
                            disabled={!searchTerm &&
                                advancedFilters.status.length === 0 &&
                                advancedFilters.produtos.length === 0 &&
                                !advancedFilters.valorMin &&
                                !advancedFilters.valorMax &&
                                !advancedFilters.dataInicio &&
                                !advancedFilters.dataFim}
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
                            <div className="grid grid-cols-3 gap-4">
                                <MultiSelect
                                    label="Status"
                                    options={statusOptions}
                                    selectedValues={advancedFilters.status}
                                    onChange={(values) => setAdvancedFilters({ ...advancedFilters, status: values })}
                                    placeholder="Todos os status"
                                />
                                <MultiSelect
                                    label="Produto"
                                    options={productOptions}
                                    selectedValues={advancedFilters.produtos}
                                    onChange={(values) => setAdvancedFilters({ ...advancedFilters, produtos: values })}
                                    placeholder="Todos os produtos"
                                />
                                <DateRangePicker
                                    label="Data de Negociação"
                                    startDate={advancedFilters.dataInicio}
                                    endDate={advancedFilters.dataFim}
                                    onStartDateChange={(date) => setAdvancedFilters({ ...advancedFilters, dataInicio: date })}
                                    onEndDateChange={(date) => setAdvancedFilters({ ...advancedFilters, dataFim: date })}
                                />
                            </div>

                            <div className="grid grid-cols-3 gap-4">
                                <FloatingLabelCurrencyInput
                                    label="Valor Mínimo"
                                    value={advancedFilters.valorMin}
                                    onChange={(value) => setAdvancedFilters({ ...advancedFilters, valorMin: value })}
                                />
                                <FloatingLabelCurrencyInput
                                    label="Valor Máximo"
                                    value={advancedFilters.valorMax}
                                    onChange={(value) => setAdvancedFilters({ ...advancedFilters, valorMax: value })}
                                />
                            </div>
                        </div>

                        <div className="flex justify-end gap-3 mt-6">
                            <Button variant="ghost" onClick={handleClearFilters}>
                                Limpar Filtros Avançados
                            </Button>
                            <Button variant="primary" onClick={handleApplyFilters}>
                                Aplicar Filtros
                            </Button>
                        </div>
                    </div>
                )}
            </div>

            {/* Results Table */}
            <div className="mb-4 flex items-center justify-between">
                <p className="text-gray-600">
                    Exibindo <span className="font-semibold text-gray-900">{currentNegotiations.length}</span> de <span className="font-semibold text-gray-900">{filteredNegotiations.length}</span> resultado(s)
                </p>
                <div className="flex items-center gap-2">
                    <label className="text-gray-600 text-sm">Itens por página:</label>
                    <select
                        value={itemsPerPage}
                        onChange={(e) => {
                            setItemsPerPage(Number(e.target.value));
                            setCurrentPage(1);
                        }}
                        className="px-3 py-1.5 border border-gray-300 rounded-md bg-white text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#0066ff] focus:border-transparent"
                    >
                        <option value={10}>10</option>
                        <option value={25}>25</option>
                        <option value={50}>50</option>
                        <option value={100}>100</option>
                    </select>
                </div>
            </div>

            <div className="bg-white rounded-lg shadow overflow-hidden mb-6">
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead className="bg-white border-b border-gray-200">
                            <tr>
                                <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase tracking-wider">Status</th>
                                <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase tracking-wider">Data</th>
                                <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase tracking-wider">Aluno</th>
                                <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase tracking-wider">Produto</th>
                                <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase tracking-wider">Valor da Negociação</th>
                                <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase tracking-wider">Recuperado</th>
                                <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase tracking-wider">Restante</th>
                                <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase tracking-wider min-w-[120px]">Progresso</th>
                                <th className="px-6 py-3 text-center text-gray-700 text-xs uppercase tracking-wider">Ações</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-200">
                            {currentNegotiations.length === 0 ? (
                                <tr>
                                    <td colSpan={9} className="px-6 py-8 text-center text-gray-500">
                                        Nenhuma negociação encontrada
                                    </td>
                                </tr>
                            ) : (
                                currentNegotiations.map((negotiation) => {
                                    const debtor = getDebtorInfo(negotiation.debtorId);
                                    const statusInfo = getStatusInfo(negotiation.status);
                                    const values = calculateNegotiationValues(negotiation);

                                    return (
                                        <tr key={negotiation.id} className="hover:bg-gray-50">
                                            <td className="px-6 py-4">
                                                <span className={`inline-block px-3 py-1 rounded-full text-sm ${statusInfo.color}`}>
                                                    {statusInfo.label}
                                                </span>
                                            </td>
                                            <td className="px-6 py-4 text-gray-900">{formatDate(negotiation.createdAt)}</td>
                                            <td className="px-6 py-4">
                                                <p className="text-gray-900">{debtor?.name || 'N/A'}</p>
                                                <p className="text-gray-500 text-xs">{debtor?.email || ''}</p>
                                            </td>
                                            <td className="px-6 py-4 text-gray-900">{debtor?.product || 'N/A'}</td>
                                            <td className="px-6 py-4 text-gray-900">{formatCurrency(values.valorOriginal)}</td>
                                            <td className="px-6 py-4 text-green-600">{formatCurrency(values.valorRecuperado)}</td>
                                            <td className="px-6 py-4 text-gray-900">{formatCurrency(values.saldoRemanescente)}</td>
                                            <td className="px-6 py-4">
                                                <div className="flex items-center gap-2">
                                                    <div className="flex-1 bg-gray-200 rounded-full h-2 overflow-hidden">
                                                        <div
                                                            className="bg-blue-600 h-full transition-all"
                                                            style={{ width: `${Math.min(values.percentualPago, 100)}%` }}
                                                        />
                                                    </div>
                                                    <span className="text-xs text-gray-600 min-w-[45px]">
                                                        {values.percentualPago.toFixed(1)}%
                                                    </span>
                                                </div>
                                            </td>
                                            <td className="px-6 py-4">
                                                <div className="flex items-center justify-center gap-2">
                                                    <button
                                                        onClick={() => onViewDebtor(negotiation.debtorId)}
                                                        className="p-2 text-[#0066ff] hover:bg-blue-50 rounded-lg"
                                                        title="Ver Perfil"
                                                    >
                                                        <Eye className="w-4 h-4" />
                                                    </button>
                                                    {onViewPaymentLinks && (
                                                        <button
                                                            onClick={() => onViewPaymentLinks(negotiation.debtorId)}
                                                            className="p-2 text-[#0066ff] hover:bg-blue-50 rounded-lg"
                                                            title="Ver Links"
                                                        >
                                                            <Link className="w-4 h-4" />
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
                <div className="flex items-center justify-center gap-2 mb-6">
                    <button
                        onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
                        disabled={currentPage === 1}
                        className="p-2 border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        <ChevronLeft className="w-5 h-5" />
                    </button>

                    {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                        let pageNum;
                        if (totalPages <= 5) {
                            pageNum = i + 1;
                        } else if (currentPage <= 3) {
                            pageNum = i + 1;
                        } else if (currentPage >= totalPages - 2) {
                            pageNum = totalPages - 4 + i;
                        } else {
                            pageNum = currentPage - 2 + i;
                        }

                        return (
                            <button
                                key={pageNum}
                                onClick={() => setCurrentPage(pageNum)}
                                className={`px-4 py-2 border rounded-md ${currentPage === pageNum
                                        ? 'bg-[#0066ff] text-white border-[#0066ff]'
                                        : 'border-gray-300 hover:bg-gray-50 text-gray-700'
                                    }`}
                            >
                                {pageNum}
                            </button>
                        );
                    })}

                    <button
                        onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
                        disabled={currentPage === totalPages}
                        className="p-2 border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        <ChevronRight className="w-5 h-5" />
                    </button>
                </div>
            )}
        </div>
    );
}