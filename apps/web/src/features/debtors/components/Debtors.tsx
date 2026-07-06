'use client';

import { useState, useMemo, useEffect } from 'react';
import { User } from '@/features/users/types/user.types';
import { Debtor } from '@/features/debtors/types/debtor.types';
import { auditService } from '@/features/audit/services/audit.service';
import { debtorsService } from '@/features/debtors/services/debtors.service';
import { useDebtors } from '@/features/debtors/hooks/useDebtors';
import { canCreateInModule, canDeleteInModule, canExportFromModule } from '@/lib/utils/permissions';
import { formatCurrency } from '@/lib/utils/formatters';
import { Users, Plus, Download, Upload, DollarSign, AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { StatCard } from '@/components/ui/StatCard';
import { DebtorFilters, AdvancedFilters } from '@/features/debtors/components/DebtorFilters';
import { DebtorTable } from '@/features/debtors/components/DebtorTable';
import { DebtorFormModal } from '@/features/debtors/components/DebtorFormModal';
import { DebtorDetail } from '@/features/debtors/components/DebtorDetail';
import { DebtorImportModal } from '@/features/debtors/components/DebtorImportModal';
import { CreateNegotiation } from '@/features/negotiations/components/CreateNegotiation';
import { PaymentLinks } from '@/features/payments/components/PaymentLinks';

interface DebtorsProps {
    currentUser: User;
    selectedDebtorId?: string | null;
    openPaymentLinksForDebtor?: string | null;
    createNegotiationForDebtor?: string | null;
    onClearSelection?: () => void;
}

const EMPTY_FILTERS: AdvancedFilters = {
    status: [],
    produtos: [],
    formasPagamento: [],
    etiquetas: [],
    paises: [],
    ultimaAtualizacao: '',
    periodoInadimplencia: '',
    valorMin: '',
    valorMax: '',
    dataInicio: '',
    dataFim: '',
};

export function Debtors({
    currentUser,
    selectedDebtorId,
    openPaymentLinksForDebtor,
    createNegotiationForDebtor,
    onClearSelection,
}: DebtorsProps) {
    const { debtors, sellers, loadData, refreshDebtors } = useDebtors();

    useEffect(() => { loadData(); }, []);

    // View state
    const [showModal, setShowModal] = useState(false);
    const [showImportModal, setShowImportModal] = useState(false);
    const [showDetailView, setShowDetailView] = useState(false);
    const [showCreateNegotiation, setShowCreateNegotiation] = useState(false);
    const [showPaymentLinks, setShowPaymentLinks] = useState(false);

    // Selection state
    const [selectedDebtor, setSelectedDebtor] = useState<Debtor | null>(null);
    const [editingDebtor, setEditingDebtor] = useState<Debtor | null>(null);
    const [editingFromDetail, setEditingFromDetail] = useState(false);
    const [selectedNegotiationId, setSelectedNegotiationId] = useState<string | null>(null);

    // Pagination
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage, setItemsPerPage] = useState(25);

    // Filters
    const [searchTerm, setSearchTerm] = useState('');
    const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
    const [advancedFilters, setAdvancedFilters] = useState<AdvancedFilters>(EMPTY_FILTERS);

    // Auto-open debtor detail if selectedDebtorId is provided
    useEffect(() => {
        if (selectedDebtorId) {
            const debtor = debtors.find(d => d.id === selectedDebtorId);
            if (debtor) { setSelectedDebtor(debtor); setShowDetailView(true); }
        }
    }, [selectedDebtorId, debtors]);

    // Auto-open payment links
    useEffect(() => {
        if (openPaymentLinksForDebtor) {
            const debtor = debtors.find(d => d.id === openPaymentLinksForDebtor);
            if (debtor) { setSelectedDebtor(debtor); setShowDetailView(false); setShowPaymentLinks(true); }
        }
    }, [openPaymentLinksForDebtor, debtors]);

    // Auto-open create negotiation
    useEffect(() => {
        if (createNegotiationForDebtor) {
            const debtor = debtors.find(d => d.id === createNegotiationForDebtor);
            if (debtor) { setSelectedDebtor(debtor); setShowDetailView(false); setShowCreateNegotiation(true); }
        }
    }, [createNegotiationForDebtor, debtors]);

    const getDaysOverdue = (debtDate: string): number => {
        if (!debtDate) return 0;
        const today = new Date();
        const debt = new Date(debtDate);
        if (isNaN(debt.getTime())) return 0;
        return Math.ceil(Math.abs(today.getTime() - debt.getTime()) / (1000 * 60 * 60 * 24));
    };

    const filteredDebtors = useMemo(() => {
        return debtors.filter(debtor => {
            const matchesSearch = !searchTerm ||
                debtor.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                debtor.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
                debtor.phone.includes(searchTerm) ||
                debtor.cpfCnpj.includes(searchTerm);

            const matchesStatus = advancedFilters.status.length === 0 || advancedFilters.status.includes(debtor.status);
            const matchesProduto = advancedFilters.produtos.length === 0 || (debtor.product && advancedFilters.produtos.includes(debtor.product));
            const matchesEtiqueta = advancedFilters.etiquetas.length === 0 || (debtor.tag && advancedFilters.etiquetas.includes(debtor.tag));
            const matchesPais = advancedFilters.paises.length === 0 || (debtor.country && advancedFilters.paises.includes(debtor.country));

            let matchesPeriodo = true;
            if (advancedFilters.periodoInadimplencia) {
                matchesPeriodo = getDaysOverdue(debtor.debtDate) >= parseInt(advancedFilters.periodoInadimplencia);
            }

            const matchesValorMin = !advancedFilters.valorMin || debtor.totalDebt >= parseFloat(advancedFilters.valorMin);
            const matchesValorMax = !advancedFilters.valorMax || debtor.totalDebt <= parseFloat(advancedFilters.valorMax);
            const matchesDataInicio = !advancedFilters.dataInicio || new Date(debtor.debtDate) >= new Date(advancedFilters.dataInicio);
            const matchesDataFim = !advancedFilters.dataFim || new Date(debtor.debtDate) <= new Date(advancedFilters.dataFim);

            return matchesSearch && matchesStatus && matchesProduto && matchesEtiqueta && matchesPais &&
                matchesPeriodo && matchesValorMin && matchesValorMax && matchesDataInicio && matchesDataFim;
        });
    }, [debtors, searchTerm, advancedFilters]);

    const totalPages = Math.ceil(filteredDebtors.length / itemsPerPage);
    const paginatedDebtors = useMemo(() => {
        const start = (currentPage - 1) * itemsPerPage;
        return filteredDebtors.slice(start, start + itemsPerPage);
    }, [filteredDebtors, currentPage, itemsPerPage]);

    const hasActiveFilters =
        !!searchTerm ||
        advancedFilters.status.length > 0 ||
        advancedFilters.produtos.length > 0 ||
        advancedFilters.etiquetas.length > 0 ||
        advancedFilters.paises.length > 0 ||
        !!advancedFilters.periodoInadimplencia ||
        !!advancedFilters.valorMin ||
        !!advancedFilters.valorMax ||
        !!advancedFilters.dataInicio ||
        !!advancedFilters.dataFim;

    const handleClearFilters = () => {
        setSearchTerm('');
        setAdvancedFilters(EMPTY_FILTERS);
        setCurrentPage(1);
    };

    const handleCreate = () => {
        setEditingDebtor(null);
        setShowModal(true);
    };

    const handleEdit = (debtor: Debtor) => {
        setEditingDebtor(debtor);
        setShowModal(true);
    };

    const handleViewDetails = (debtor: Debtor) => {
        setSelectedDebtor(debtor);
        setShowDetailView(true);
    };

    const handleBackFromDetail = () => {
        setShowDetailView(false);
        setShowCreateNegotiation(false);
        setSelectedDebtor(null);
        refreshDebtors();
        if (onClearSelection) onClearSelection();
    };

    const handleEditFromDetail = (debtor: Debtor) => {
        setShowDetailView(false);
        setEditingDebtor(debtor);
        setEditingFromDetail(true);
        setShowModal(true);
    };

    const handleCreateNegotiation = (debtor: Debtor) => {
        setSelectedDebtor(debtor);
        setShowDetailView(false);
        setShowCreateNegotiation(true);
    };

    const handleBackFromNegotiation = () => {
        setShowCreateNegotiation(false);
        setSelectedDebtor(null);
        refreshDebtors();
        if (onClearSelection) onClearSelection();
    };

    const handleShowPaymentLinks = (debtor: Debtor) => {
        setSelectedDebtor(debtor);
        setShowDetailView(false);
        setShowPaymentLinks(true);
    };

    const handleBackFromPaymentLinks = () => {
        setShowPaymentLinks(false);
        if (selectedDebtor) setShowDetailView(true);
    };

    const handleModalSuccess = async () => {
        await refreshDebtors();
        if (editingFromDetail && editingDebtor) {
            const fresh = await debtorsService.list();
            const updated = fresh.find((d: Debtor) => d.id === editingDebtor.id);
            if (updated) setSelectedDebtor(updated);
            setShowDetailView(true);
            setEditingFromDetail(false);
        }
        setShowModal(false);
        setEditingDebtor(null);
    };

    const handleModalClose = () => {
        setShowModal(false);
        setEditingDebtor(null);
    };

    const handleBackToDetail = () => {
        setShowModal(false);
        if (editingDebtor) setSelectedDebtor(editingDebtor);
        setShowDetailView(true);
        setEditingFromDetail(false);
        setEditingDebtor(null);
    };

    const handleExport = () => {
        const csvContent = [
            ['Nome', 'Email', 'Telefone', 'CPF/CNPJ', 'Valor Devido', 'Tempo de Inadimplência', 'Status', 'Data da Dívida'].join(','),
            ...filteredDebtors.map(d =>
                [d.name, d.email, d.phone, d.cpfCnpj, d.totalDebt, `${getDaysOverdue(d.debtDate)} dias`, d.status, d.debtDate].join(',')
            ),
        ].join('\n');

        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `inadimplentes_${new Date().toISOString().split('T')[0]}.csv`;
        a.click();

        auditService.create({ action: 'Exportar', module: 'devedores', details: `Exportados ${filteredDebtors.length} inadimplentes` });
    };

    const handleDelete = async (debtor: Debtor) => {
        if (!window.confirm(`Remover "${debtor.name}"? Esta ação não pode ser desfeita.`)) return;
        try {
            await debtorsService.remove(debtor.id);
            if (selectedDebtor?.id === debtor.id) {
                setSelectedDebtor(null);
                setShowDetailView(false);
            }
            await refreshDebtors();
        } catch {
            alert('Erro ao remover o devedor. Tente novamente.');
        }
    };

    // Sub-page renders
    if (showDetailView && selectedDebtor) {
        return (
            <DebtorDetail
                debtor={selectedDebtor}
                currentUser={currentUser}
                onBack={handleBackFromDetail}
                onEdit={handleEditFromDetail}
                onCreateNegotiation={handleCreateNegotiation}
                onShowPaymentLinks={handleShowPaymentLinks}
            />
        );
    }

    if (showCreateNegotiation && selectedDebtor) {
        return (
            <CreateNegotiation
                debtor={selectedDebtor}
                currentUser={currentUser}
                onBack={handleBackFromNegotiation}
                onNavigateToLinks={(negotiationId) => {
                    setSelectedNegotiationId(negotiationId);
                    setShowCreateNegotiation(false);
                    setShowPaymentLinks(true);
                }}
            />
        );
    }

    if (showPaymentLinks && selectedDebtor) {
        return (
            <PaymentLinks
                debtor={selectedDebtor}
                currentUser={currentUser}
                onBack={handleBackFromPaymentLinks}
            />
        );
    }

    return (
        <div className="p-4 md:p-6 lg:p-8 bg-gray-50 min-h-screen">
            {/* Header */}
            <div className="mb-6 md:mb-8">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
                    <div>
                        <h1 className="text-gray-900 text-[24px] font-semibold mb-2">Gestão de Inadimplentes</h1>
                        <p className="text-gray-600 text-sm md:text-base">Listagem e busca de alunos inadimplentes</p>
                    </div>
                    <div className="flex gap-3">
                        {canExportFromModule(currentUser.role, 'debtors') && (
                            <Button variant="outline" size="md" icon={Download} onClick={handleExport} className="flex-1 md:flex-initial">
                                <span className="hidden sm:inline">Exportar</span>
                                <span className="sm:hidden">Export</span>
                            </Button>
                        )}
                        {canCreateInModule(currentUser.role, 'debtors') && (
                            <Button variant="outline" size="md" icon={Upload} onClick={() => setShowImportModal(true)} className="flex-1 md:flex-initial">
                                <span className="hidden sm:inline">Importar</span>
                                <span className="sm:hidden">Import</span>
                            </Button>
                        )}
                        {canCreateInModule(currentUser.role, 'debtors') && (
                            <Button variant="primary" size="md" icon={Plus} onClick={handleCreate} className="flex-1 md:flex-initial">
                                <span className="hidden sm:inline">Novo Inadimplente</span>
                                <span className="sm:hidden">Novo</span>
                            </Button>
                        )}
                    </div>
                </div>

                {/* Stats Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6">
                    <StatCard
                        label="Total de Inadimplentes"
                        value={filteredDebtors.length}
                        icon={Users}
                        variant="default"
                        description={`${debtors.length} no total`}
                    />
                    <StatCard
                        label="Valor Total em Aberto"
                        value={formatCurrency(filteredDebtors.reduce((sum, d) => sum + d.totalDebt, 0))}
                        icon={DollarSign}
                        variant="danger"
                        description="Soma de todas as dívidas"
                    />
                    <StatCard
                        label="Tempo Médio de Inadimplência"
                        value={`${Math.round(filteredDebtors.reduce((sum, d) => sum + getDaysOverdue(d.debtDate), 0) / (filteredDebtors.length || 1))} dias`}
                        icon={AlertTriangle}
                        variant="warning"
                        description="Média geral"
                    />
                </div>
            </div>

            <DebtorFilters
                searchTerm={searchTerm}
                onSearchChange={(term) => { setSearchTerm(term); setCurrentPage(1); }}
                advancedFilters={advancedFilters}
                onAdvancedFiltersChange={(filters) => { setAdvancedFilters(filters); setCurrentPage(1); }}
                showAdvancedFilters={showAdvancedFilters}
                onToggleAdvancedFilters={() => setShowAdvancedFilters(prev => !prev)}
                onClearFilters={handleClearFilters}
                hasActiveFilters={hasActiveFilters}
            />

            <DebtorTable
                debtors={paginatedDebtors}
                totalCount={filteredDebtors.length}
                currentPage={currentPage}
                itemsPerPage={itemsPerPage}
                totalPages={totalPages}
                onPageChange={setCurrentPage}
                onItemsPerPageChange={(count) => { setItemsPerPage(count); setCurrentPage(1); }}
                onViewDetails={handleViewDetails}
                getDaysOverdue={getDaysOverdue}
                onDelete={canDeleteInModule(currentUser.role, 'debtors') ? handleDelete : undefined}
            />

            {showModal && (
                <DebtorFormModal
                    editingDebtor={editingDebtor}
                    sellers={sellers}
                    existingDebtors={debtors}
                    editingFromDetail={editingFromDetail}
                    onClose={handleModalClose}
                    onSuccess={handleModalSuccess}
                    onBackToDetail={handleBackToDetail}
                />
            )}

            {showImportModal && (
                <DebtorImportModal
                    onClose={() => setShowImportModal(false)}
                    onSuccess={refreshDebtors}
                />
            )}
        </div>
    );
}
