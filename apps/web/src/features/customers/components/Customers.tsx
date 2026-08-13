'use client';

import { useState, useMemo, useEffect, useRef } from 'react';
import { User } from '@/features/users/types/user.types';
import { Customer } from '@/features/customers/types/customer.types';
import { auditService } from '@/features/audit/services/audit.service';
import { customersService } from '@/features/customers/services/customers.service';
import { useCustomers } from '@/features/customers/hooks/useCustomers';
import { canCreateInModule, canDeleteInModule, canExportFromModule } from '@/lib/utils/permissions';
import { formatCurrency } from '@/lib/utils/formatters';
import { Users, Plus, Download, Upload, DollarSign, AlertTriangle, MapPin, ArrowLeft } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { StatCard } from '@/components/ui/StatCard';
import { CustomerFilters, AdvancedFilters } from '@/features/customers/components/CustomerFilters';
import { CustomerTable } from '@/features/customers/components/CustomerTable';
import { CustomerAddressesTable } from '@/features/customers/components/CustomerAddressesTable';
import { CustomerFormModal } from '@/features/customers/components/CustomerFormModal';
import { CustomerDetail } from '@/features/customers/components/CustomerDetail';
import { CustomerImportModal } from '@/features/customers/components/CustomerImportModal';
import { CreateNegotiation } from '@/features/negotiations/components/CreateNegotiation';
import { PaymentLinks } from '@/features/payments/components/PaymentLinks';

interface CustomersProps {
    currentUser: User;
    selectedCustomerId?: string | null;
    openPaymentLinksForCustomer?: string | null;
    paymentLinksNegotiationId?: string | null;
    createNegotiationForCustomer?: string | null;
    onSelectCustomer?: (customerId: string | null) => void;
    onOpenPaymentLinks?: (customerId: string, negotiationId?: string | null) => void;
    onOpenCreateNegotiation?: (customerId: string) => void;
    onClearSelection?: () => void;
}

const EMPTY_FILTERS: AdvancedFilters = {
    status: [],
    tags: [],
    countries: [],
    products: [],
    periodoInadimplencia: '',
    valorMin: '',
    valorMax: '',
    dataInicio: '',
    dataFim: '',
    somenteVencidos: false,
};

export function Customers({
    currentUser,
    selectedCustomerId,
    openPaymentLinksForCustomer,
    paymentLinksNegotiationId,
    createNegotiationForCustomer,
    onSelectCustomer,
    onOpenPaymentLinks,
    onOpenCreateNegotiation,
    onClearSelection,
}: CustomersProps) {
    const { customers, sellers, loadData, refreshCustomers } = useCustomers();

    useEffect(() => { loadData(); }, []);

    // View state
    const [showModal, setShowModal] = useState(false);
    const [showImportModal, setShowImportModal] = useState(false);
    const [showDetailView, setShowDetailView] = useState(false);
    const [showCreateNegotiation, setShowCreateNegotiation] = useState(false);
    const [showPaymentLinks, setShowPaymentLinks] = useState(false);
    const [showAddresses, setShowAddresses] = useState(false);

    // Selection state
    const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
    const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
    const [editingFromDetail, setEditingFromDetail] = useState(false);
    const [selectedNegotiationId, setSelectedNegotiationId] = useState<string | null>(null);

    // Pagination
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage, setItemsPerPage] = useState(25);

    // Filters
    const [searchTerm, setSearchTerm] = useState('');
    const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
    const [advancedFilters, setAdvancedFilters] = useState<AdvancedFilters>(EMPTY_FILTERS);

    // Auto-open customer detail if selectedCustomerId is provided. Guardado por
    // lastAutoOpenedIdRef pra só abrir uma vez por id — sem isso, fechar o
    // detalhe (handleBackFromDetail) chama refreshCustomers() e limpa a URL ao
    // mesmo tempo; se a lista recarregar antes da URL atualizar, este efeito via
    // a dependência `customers` reabria a tela na hora, fazendo a seta "Voltar"
    // parecer não fazer nada.
    const lastAutoOpenedIdRef = useRef<string | null>(null);
    useEffect(() => {
        if (!selectedCustomerId) {
            lastAutoOpenedIdRef.current = null;
            return;
        }
        if (lastAutoOpenedIdRef.current === selectedCustomerId) return;
        const customer = customers.find(c => c.id === selectedCustomerId);
        if (customer) {
            setSelectedCustomer(customer);
            setShowDetailView(true);
            lastAutoOpenedIdRef.current = selectedCustomerId;
        }
    }, [selectedCustomerId, customers]);

    // Auto-open payment links
    useEffect(() => {
        if (openPaymentLinksForCustomer) {
            const customer = customers.find(c => c.id === openPaymentLinksForCustomer);
            if (customer) { setSelectedCustomer(customer); setShowDetailView(false); setSelectedNegotiationId(paymentLinksNegotiationId ?? null); setShowPaymentLinks(true); }
        }
    }, [openPaymentLinksForCustomer, paymentLinksNegotiationId, customers]);

    // Auto-open create negotiation. Mesmo guard da ref acima — handleBackFromNegotiation
    // também chama refreshCustomers() + onClearSelection() juntos, sujeito à mesma
    // corrida (lista recarrega antes da URL, este efeito reabre a tela na hora).
    const lastAutoOpenedNegotiationIdRef = useRef<string | null>(null);
    useEffect(() => {
        if (!createNegotiationForCustomer) {
            lastAutoOpenedNegotiationIdRef.current = null;
            return;
        }
        if (lastAutoOpenedNegotiationIdRef.current === createNegotiationForCustomer) return;
        const customer = customers.find(c => c.id === createNegotiationForCustomer);
        if (customer) {
            setSelectedCustomer(customer);
            setShowDetailView(false);
            setShowCreateNegotiation(true);
            lastAutoOpenedNegotiationIdRef.current = createNegotiationForCustomer;
        }
    }, [createNegotiationForCustomer, customers]);

    const getDaysOverdue = (dueDate: string | null): number => {
        if (!dueDate) return 0;
        const today = new Date();
        const due = new Date(dueDate);
        if (isNaN(due.getTime())) return 0;
        return Math.ceil(Math.abs(today.getTime() - due.getTime()) / (1000 * 60 * 60 * 24));
    };

    const filteredCustomers = useMemo(() => {
        return customers.filter(customer => {
            const term = searchTerm.toLowerCase();
            const matchesSearch = !searchTerm ||
                customer.name.toLowerCase().includes(term) ||
                (customer.email ?? '').toLowerCase().includes(term) ||
                (customer.phone ?? '').includes(searchTerm) ||
                (customer.cpfCnpj ?? '').includes(searchTerm);

            const matchesStatus = advancedFilters.status.length === 0 || advancedFilters.status.includes(customer.status);
            const matchesTag = advancedFilters.tags.length === 0 || (customer.tag && advancedFilters.tags.includes(customer.tag));
            const matchesCountry = advancedFilters.countries.length === 0 || (customer.country && advancedFilters.countries.includes(customer.country));
            const matchesProduct = advancedFilters.products.length === 0 ||
                customer.productDescriptions.some(p => advancedFilters.products.includes(p));

            const matchesValorMin = !advancedFilters.valorMin || customer.openAmount >= parseFloat(advancedFilters.valorMin);
            const matchesValorMax = !advancedFilters.valorMax || customer.openAmount <= parseFloat(advancedFilters.valorMax);
            const matchesDataInicio = !advancedFilters.dataInicio || !customer.oldestOverdueDueDate ||
                new Date(customer.oldestOverdueDueDate) >= new Date(advancedFilters.dataInicio);
            const matchesDataFim = !advancedFilters.dataFim || !customer.oldestOverdueDueDate ||
                new Date(customer.oldestOverdueDueDate) <= new Date(advancedFilters.dataFim);
            // Vencido = tem parcela em atraso (o backend só popula oldestOverdueDueDate
            // quando há installment OVERDUE).
            const matchesVencidos = !advancedFilters.somenteVencidos || !!customer.oldestOverdueDueDate;

            return matchesSearch && matchesStatus && matchesTag && matchesCountry && matchesProduct &&
                matchesValorMin && matchesValorMax && matchesDataInicio && matchesDataFim && matchesVencidos;
        });
    }, [customers, searchTerm, advancedFilters]);

    const productOptions = useMemo(() => {
        const values = new Set<string>();
        customers.forEach(c => c.productDescriptions.forEach(p => values.add(p)));
        return Array.from(values).sort((a, b) => a.localeCompare(b, 'pt-BR'));
    }, [customers]);

    // "Período de Inadimplência" ordena pela data de vencimento mais antiga em
    // aberto (oldestOverdueDueDate); clientes sem parcela vencida vão para o final.
    const sortedCustomers = useMemo(() => {
        const direction = advancedFilters.periodoInadimplencia;
        if (direction !== 'recente' && direction !== 'antigo') return filteredCustomers;

        return [...filteredCustomers].sort((a, b) => {
            const dateA = a.oldestOverdueDueDate ? new Date(a.oldestOverdueDueDate).getTime() : null;
            const dateB = b.oldestOverdueDueDate ? new Date(b.oldestOverdueDueDate).getTime() : null;
            if (dateA === null && dateB === null) return 0;
            if (dateA === null) return 1;
            if (dateB === null) return -1;
            return direction === 'recente' ? dateB - dateA : dateA - dateB;
        });
    }, [filteredCustomers, advancedFilters.periodoInadimplencia]);

    const totalPages = Math.ceil(sortedCustomers.length / itemsPerPage);
    const paginatedCustomers = useMemo(() => {
        const start = (currentPage - 1) * itemsPerPage;
        return sortedCustomers.slice(start, start + itemsPerPage);
    }, [sortedCustomers, currentPage, itemsPerPage]);

    const hasActiveFilters =
        !!searchTerm ||
        advancedFilters.status.length > 0 ||
        advancedFilters.tags.length > 0 ||
        advancedFilters.countries.length > 0 ||
        advancedFilters.products.length > 0 ||
        !!advancedFilters.periodoInadimplencia ||
        !!advancedFilters.valorMin ||
        !!advancedFilters.valorMax ||
        !!advancedFilters.dataInicio ||
        !!advancedFilters.dataFim ||
        advancedFilters.somenteVencidos;

    const handleClearFilters = () => {
        setSearchTerm('');
        setAdvancedFilters(EMPTY_FILTERS);
        setCurrentPage(1);
    };

    const handleCreate = () => {
        setEditingCustomer(null);
        setShowModal(true);
    };

    const handleEdit = (customer: Customer) => {
        setEditingCustomer(customer);
        setShowModal(true);
    };

    const handleViewDetails = (customer: Customer) => {
        setSelectedCustomer(customer);
        setShowDetailView(true);
        if (onSelectCustomer) onSelectCustomer(customer.id);
    };

    const handleBackFromDetail = () => {
        setShowDetailView(false);
        setShowCreateNegotiation(false);
        setSelectedCustomer(null);
        refreshCustomers();
        if (onClearSelection) onClearSelection();
    };

    const handleEditFromDetail = (customer: Customer) => {
        // Mantém a tela de detalhe montada — o modal de edição abre POR CIMA dela.
        // Antes isso setava showDetailView=false, o que fazia a lista "Gestão de
        // Inadimplentes" aparecer no fundo em vez do aluno sendo editado.
        setEditingCustomer(customer);
        setEditingFromDetail(true);
        setShowModal(true);
    };

    const handleCreateNegotiation = (customer: Customer) => {
        setSelectedCustomer(customer);
        setShowDetailView(false);
        setShowCreateNegotiation(true);
        if (onOpenCreateNegotiation) onOpenCreateNegotiation(customer.id);
    };

    const handleBackFromNegotiation = () => {
        setShowCreateNegotiation(false);
        setSelectedCustomer(null);
        refreshCustomers();
        if (onClearSelection) onClearSelection();
    };

    const handleShowPaymentLinks = (customer: Customer, negotiationId?: string) => {
        setSelectedCustomer(customer);
        setShowDetailView(false);
        setSelectedNegotiationId(negotiationId ?? null);
        setShowPaymentLinks(true);
        if (onOpenPaymentLinks) onOpenPaymentLinks(customer.id, negotiationId ?? null);
    };

    const handleBackFromPaymentLinks = () => {
        setShowPaymentLinks(false);
        if (selectedCustomer) {
            setShowDetailView(true);
            if (onSelectCustomer) onSelectCustomer(selectedCustomer.id);
        }
    };

    const handleModalSuccess = async () => {
        await refreshCustomers();
        if (editingFromDetail && editingCustomer) {
            const updated = await customersService.get(editingCustomer.id).catch(() => null);
            if (updated) setSelectedCustomer(updated);
            setShowDetailView(true);
            setEditingFromDetail(false);
        }
        setShowModal(false);
        setEditingCustomer(null);
    };

    const handleModalClose = () => {
        setShowModal(false);
        setEditingCustomer(null);
        setEditingFromDetail(false);
    };

    const handleBackToDetail = () => {
        setShowModal(false);
        if (editingCustomer) setSelectedCustomer(editingCustomer);
        setShowDetailView(true);
        setEditingFromDetail(false);
        setEditingCustomer(null);
    };

    const handleExport = () => {
        const csvContent = [
            ['Nome', 'Email', 'Telefone', 'CPF/CNPJ', 'Valor Devido', 'Tempo de Inadimplência', 'Status', 'Parcela em Atraso Mais Antiga'].join(','),
            ...filteredCustomers.map(c =>
                [c.name, c.email ?? '', c.phone ?? '', c.cpfCnpj ?? '', c.openAmount, `${getDaysOverdue(c.oldestOverdueDueDate)} dias`, c.status, c.oldestOverdueDueDate ?? ''].join(',')
            ),
        ].join('\n');

        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `inadimplentes_${new Date().toISOString().split('T')[0]}.csv`;
        a.click();

        auditService.create({ action: 'Exportar', module: 'devedores', details: `Exportados ${filteredCustomers.length} inadimplentes` });
    };

    const handleExportAddresses = () => {
        const csvContent = [
            ['Cliente', 'Endereço', 'Cidade', 'Estado', 'CEP', 'País'].join(','),
            ...filteredCustomers.map(c =>
                [c.name, c.address ?? '', c.city ?? '', c.state ?? '', c.zipCode ?? '', c.country ?? ''].join(',')
            ),
        ].join('\n');

        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `enderecos_${new Date().toISOString().split('T')[0]}.csv`;
        a.click();

        auditService.create({ action: 'Exportar', module: 'devedores', details: `Exportados ${filteredCustomers.length} endereços` });
    };

    const handleDelete = async (customer: Customer) => {
        if (!window.confirm(`Remover "${customer.name}"? Esta ação não pode ser desfeita.`)) return;
        try {
            await customersService.remove(customer.id);
            if (selectedCustomer?.id === customer.id) {
                setSelectedCustomer(null);
                setShowDetailView(false);
            }
            await refreshCustomers();
        } catch {
            toast.error('Erro ao remover o cliente. Tente novamente.');
        }
    };

    // Modal de edição/criação — extraído para poder ser exibido tanto sobre a
    // lista quanto sobre a tela de detalhe do aluno (edição a partir do detalhe).
    const customerFormModal = showModal ? (
        <CustomerFormModal
            editingCustomer={editingCustomer}
            sellers={sellers}
            existingCustomers={customers}
            editingFromDetail={editingFromDetail}
            onClose={handleModalClose}
            onSuccess={handleModalSuccess}
            onBackToDetail={handleBackToDetail}
        />
    ) : null;

    // Sub-page renders
    if (showDetailView && selectedCustomer) {
        return (
            <>
                <CustomerDetail
                    customer={selectedCustomer}
                    currentUser={currentUser}
                    onBack={handleBackFromDetail}
                    onEdit={handleEditFromDetail}
                    onCreateNegotiation={handleCreateNegotiation}
                    onShowPaymentLinks={handleShowPaymentLinks}
                />
                {customerFormModal}
            </>
        );
    }

    if (showCreateNegotiation && selectedCustomer) {
        return (
            <CreateNegotiation
                customer={selectedCustomer}
                currentUser={currentUser}
                onBack={handleBackFromNegotiation}
                onNavigateToLinks={(negotiationId: string) => {
                    setSelectedNegotiationId(negotiationId);
                    setShowCreateNegotiation(false);
                    setShowPaymentLinks(true);
                    if (onOpenPaymentLinks) onOpenPaymentLinks(selectedCustomer.id, negotiationId);
                }}
            />
        );
    }

    if (showPaymentLinks && selectedCustomer) {
        return (
            <PaymentLinks
                customer={selectedCustomer}
                currentUser={currentUser}
                onBack={handleBackFromPaymentLinks}
                negotiationId={selectedNegotiationId ?? undefined}
            />
        );
    }

    return (
        <div className="p-4 md:p-6 lg:p-8 bg-[#f5f5f5] min-h-screen">
            {/* Header */}
            <div className="mb-6 md:mb-8">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
                    <div>
                        <h1 className="text-black text-[28px] md:text-[36px] font-bold mb-2">
                            {showAddresses ? 'Endereços dos Clientes' : 'Gestão de Inadimplentes'}
                        </h1>
                        <p className="text-gray-600 text-sm md:text-base">
                            {showAddresses ? 'Endereço cadastrado de cada cliente' : 'Listagem e busca de alunos inadimplentes'}
                        </p>
                    </div>
                    <div className="flex gap-3">
                        <Button
                            variant={showAddresses ? 'primary' : 'outline'}
                            size="md"
                            icon={showAddresses ? ArrowLeft : MapPin}
                            onClick={() => { setShowAddresses(prev => !prev); setCurrentPage(1); }}
                            className="flex-1 md:flex-initial"
                        >
                            {showAddresses ? 'Voltar' : 'Endereços'}
                        </Button>
                        {canExportFromModule(currentUser.role, 'customers') && (
                            <Button variant="outline" size="md" icon={Download} onClick={showAddresses ? handleExportAddresses : handleExport} className="flex-1 md:flex-initial">
                                <span className="hidden sm:inline">Exportar</span>
                                <span className="sm:hidden">Export</span>
                            </Button>
                        )}
                        {!showAddresses && canCreateInModule(currentUser.role, 'customers') && (
                            <Button variant="outline" size="md" icon={Upload} onClick={() => setShowImportModal(true)} className="flex-1 md:flex-initial">
                                <span className="hidden sm:inline">Importar</span>
                                <span className="sm:hidden">Import</span>
                            </Button>
                        )}
                        {!showAddresses && canCreateInModule(currentUser.role, 'customers') && (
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
                        value={filteredCustomers.length}
                        icon={Users}
                        variant="default"
                        description={`${customers.length} no total`}
                    />
                    <StatCard
                        label="Valor Total em Aberto"
                        value={formatCurrency(filteredCustomers.reduce((sum, c) => sum + c.openAmount, 0))}
                        icon={DollarSign}
                        variant="danger"
                        description="Soma de todas as dívidas"
                    />
                    <StatCard
                        label="Tempo Médio de Inadimplência"
                        value={`${Math.round(filteredCustomers.reduce((sum, c) => sum + getDaysOverdue(c.oldestOverdueDueDate), 0) / (filteredCustomers.length || 1))} dias`}
                        icon={AlertTriangle}
                        variant="warning"
                        description="Média geral"
                    />
                </div>
            </div>

            <CustomerFilters
                searchTerm={searchTerm}
                onSearchChange={(term) => { setSearchTerm(term); setCurrentPage(1); }}
                advancedFilters={advancedFilters}
                onAdvancedFiltersChange={(filters) => { setAdvancedFilters(filters); setCurrentPage(1); }}
                showAdvancedFilters={showAdvancedFilters}
                onToggleAdvancedFilters={() => setShowAdvancedFilters(prev => !prev)}
                onClearFilters={handleClearFilters}
                hasActiveFilters={hasActiveFilters}
                productOptions={productOptions}
            />

            {showAddresses ? (
                <CustomerAddressesTable
                    customers={paginatedCustomers}
                    totalCount={filteredCustomers.length}
                    currentPage={currentPage}
                    itemsPerPage={itemsPerPage}
                    totalPages={totalPages}
                    onPageChange={setCurrentPage}
                    onItemsPerPageChange={(count) => { setItemsPerPage(count); setCurrentPage(1); }}
                />
            ) : (
                <CustomerTable
                    customers={paginatedCustomers}
                    totalCount={filteredCustomers.length}
                    currentPage={currentPage}
                    itemsPerPage={itemsPerPage}
                    totalPages={totalPages}
                    onPageChange={setCurrentPage}
                    onItemsPerPageChange={(count) => { setItemsPerPage(count); setCurrentPage(1); }}
                    onViewDetails={handleViewDetails}
                    getDaysOverdue={getDaysOverdue}
                    onDelete={canDeleteInModule(currentUser.role, 'customers') ? handleDelete : undefined}
                />
            )}

            {customerFormModal}

            {showImportModal && (
                <CustomerImportModal
                    onClose={() => setShowImportModal(false)}
                    onSuccess={refreshCustomers}
                />
            )}
        </div>
    );
}
