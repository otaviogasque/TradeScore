'use client';

import { useState, useMemo, useEffect, useRef } from 'react';
import { User } from '@/features/users/types/user.types';
import { Customer } from '@/features/customers/types/customer.types';
import { auditService } from '@/features/audit/services/audit.service';
import { customersService } from '@/features/customers/services/customers.service';
import { useCustomers } from '@/features/customers/hooks/useCustomers';
import { canCreateInModule, canDeleteInModule, canExportFromModule } from '@/lib/utils/permissions';
import { formatCurrency } from '@/lib/utils/formatters';
import { Users, Plus, Download, Upload, DollarSign, AlertTriangle, CalendarCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { StatCard } from '@/components/ui/StatCard';
import { CustomerFilters, AdvancedFilters } from '@/features/customers/components/CustomerFilters';
import { CustomerTable } from '@/features/customers/components/CustomerTable';
import { PageShell, PageBar } from '@/components/layout/PageShell';
import { CustomerFormModal } from '@/features/customers/components/CustomerFormModal';
import { CustomerDetail } from '@/features/customers/components/CustomerDetail';
import { CustomerImportModal } from '@/features/customers/components/CustomerImportModal';
import { CreateNegotiation } from '@/features/negotiations/components/CreateNegotiation';
import { PaymentLinks } from '@/features/payments/components/PaymentLinks';
import { downloadCsv } from '@/lib/utils/csv';
import { productLabel } from '../utils/product-label';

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
    /**
     * 'antecipacao': tela Antecipação. Mesma lista, filtros e detalhe da Gestão de
     * Inadimplentes, mas só com alunos Em dia ou com renegociação em aberto, e o
     * detalhe oferece "Adiantar Parcelas" no lugar de "Registrar Negociação".
     */
    variant?: 'inadimplentes' | 'antecipacao';
}

// Quem pode adiantar parcela: tem dívida aberta sem nada vencido (em_dia) ou já
// tem renegociação em andamento (em_negociacao). Ver customer-summary.ts na API.
const ANTECIPACAO_STATUSES = ['em_dia', 'em_negociacao'];

// Lista de trabalho da Gestão de Inadimplentes (decisão de 28/11/2026): sem
// busca e sem filtro de status, só quem está inadimplente ou em negociação. Até
// então a tela listava a base inteira (em dia, quitados, inativos) e o card
// "Total de Inadimplentes" contava todo mundo. Buscando um nome, aparece
// qualquer aluno — é assim que se confere quem já quitou; e filtrar por status
// mostra o que foi escolhido.
const INADIMPLENTES_DEFAULT_STATUSES = ['ativo', 'em_negociacao'];

// Comparação de produto: sem acento e sem caixa (agrupa grafias da origem).
const normalizeText = (s: string) =>
    (s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

const productKey = (name: string, unit: string | null | undefined) =>
    `${normalizeText(name)}|${normalizeText(unit ?? '')}`;

const EMPTY_FILTERS: AdvancedFilters = {
    status: [],
    tags: [],
    countries: [],
    cities: [],
    states: [],
    products: [],
    periodoInadimplencia: '',
    valorMin: '',
    valorMax: '',
    dataInicio: '',
    dataFim: '',
    somenteVencidos: false,
    blacklist: '',
    // Padrão: quem só deve à plataforma fica fora da lista de trabalho.
    platform: 'ocultar',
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
    variant = 'inadimplentes',
}: CustomersProps) {
    const { customers: allCustomers, sellers, loadData, refreshCustomers } = useCustomers();
    const isAntecipacao = variant === 'antecipacao';
    // Universo da tela. Na Antecipação o recorte por status é fixo; os filtros da
    // tela trabalham dentro dele.
    const customers = useMemo(
        () => (isAntecipacao ? allCustomers.filter(c => ANTECIPACAO_STATUSES.includes(c.status)) : allCustomers),
        [allCustomers, isAntecipacao],
    );

    useEffect(() => { loadData(); }, []);

    // View state
    const [showModal, setShowModal] = useState(false);
    const [showImportModal, setShowImportModal] = useState(false);
    const [showDetailView, setShowDetailView] = useState(false);
    const [showCreateNegotiation, setShowCreateNegotiation] = useState(false);
    const [showPaymentLinks, setShowPaymentLinks] = useState(false);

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
        const customer = allCustomers.find(c => c.id === selectedCustomerId);
        if (customer) {
            setSelectedCustomer(customer);
            setShowDetailView(true);
            lastAutoOpenedIdRef.current = selectedCustomerId;
        }
    }, [selectedCustomerId, allCustomers]);

    // Auto-open payment links
    useEffect(() => {
        if (openPaymentLinksForCustomer) {
            const customer = allCustomers.find(c => c.id === openPaymentLinksForCustomer);
            if (customer) { setSelectedCustomer(customer); setShowDetailView(false); setSelectedNegotiationId(paymentLinksNegotiationId ?? null); setShowPaymentLinks(true); }
        }
    }, [openPaymentLinksForCustomer, paymentLinksNegotiationId, allCustomers]);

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
        const customer = allCustomers.find(c => c.id === createNegotiationForCustomer);
        if (customer) {
            setSelectedCustomer(customer);
            setShowDetailView(false);
            setShowCreateNegotiation(true);
            lastAutoOpenedNegotiationIdRef.current = createNegotiationForCustomer;
        }
    }, [createNegotiationForCustomer, allCustomers]);

    const getDaysOverdue = (dueDate: string | null): number => {
        if (!dueDate) return 0;
        const today = new Date();
        const due = new Date(dueDate);
        if (isNaN(due.getTime())) return 0;
        return Math.ceil(Math.abs(today.getTime() - due.getTime()) / (1000 * 60 * 60 * 24));
    };

    // Opções do filtro "Produto": cada produto (centro de custo do BigQuery ou
    // texto do cadastro) com a unidade da dívida entre parênteses — "0523 Mem
    // (Tribo)". Grafias do mesmo produto na mesma unidade ("0523 Mem" / "0523 mem")
    // viram uma opção só, com a grafia mais comum; a chave é produto+unidade sem
    // acento e sem caixa. Ordem: Tribo, depois Aldeia, depois o resto ("Outro",
    // sem unidade) — as duas unidades principais ficam no topo da lista.
    const { productOptions, productKeyByLabel } = useMemo(() => {
        const porChave = new Map<string, Map<string, number>>();
        const unidadePorChave = new Map<string, string | null>();
        for (const c of customers) {
            for (const p of c.products ?? []) {
                const chave = productKey(p.name, p.unit);
                if (!normalizeText(p.name)) continue;
                const rotulo = productLabel(p.name, p.unit);
                const contagem = porChave.get(chave) ?? new Map<string, number>();
                contagem.set(rotulo, (contagem.get(rotulo) ?? 0) + 1);
                porChave.set(chave, contagem);
                unidadePorChave.set(chave, p.unit);
            }
        }
        const keyByLabel = new Map<string, string>();
        const ordemDaUnidade = (unit: string | null | undefined) => {
            const u = normalizeText(unit ?? '');
            return u === 'tribo' ? 0 : u === 'aldeia' ? 1 : 2;
        };
        const options: Array<{ rotulo: string; ordem: number }> = [];
        for (const [chave, contagem] of porChave) {
            const rotulo = [...contagem.entries()].sort((a, b) => b[1] - a[1])[0][0];
            keyByLabel.set(rotulo, chave);
            options.push({ rotulo, ordem: ordemDaUnidade(unidadePorChave.get(chave)) });
        }
        options.sort((a, b) => a.ordem - b.ordem || a.rotulo.localeCompare(b.rotulo, 'pt-BR', { numeric: true }));
        return { productOptions: options.map(o => o.rotulo), productKeyByLabel: keyByLabel };
    }, [customers]);

    const selectedProductKeys = useMemo(
        () => new Set(advancedFilters.products.map(l => productKeyByLabel.get(l) ?? l)),
        [advancedFilters.products, productKeyByLabel],
    );

    const filteredCustomers = useMemo(() => {
        return customers.filter(customer => {
            const term = searchTerm.toLowerCase();
            const matchesSearch = !searchTerm ||
                customer.name.toLowerCase().includes(term) ||
                (customer.email ?? '').toLowerCase().includes(term) ||
                (customer.phone ?? '').includes(searchTerm) ||
                (customer.cpfCnpj ?? '').includes(searchTerm) ||
                // Produto (centro de custo) entra na busca: saiu do filtro, que agora
                // é por unidade. Digitar "0523" acha os alunos desse produto.
                (customer.productDescriptions ?? []).some(p => normalizeText(p).includes(normalizeText(searchTerm)));

            const matchesStatus = advancedFilters.status.length > 0
                ? advancedFilters.status.includes(customer.status)
                : isAntecipacao || !!searchTerm || INADIMPLENTES_DEFAULT_STATUSES.includes(customer.status);
            const matchesTag = advancedFilters.tags.length === 0 || (customer.tag && advancedFilters.tags.includes(customer.tag));
            const matchesCountry = advancedFilters.countries.length === 0 || (customer.country && advancedFilters.countries.includes(customer.country));
            const matchesCity = advancedFilters.cities.length === 0 || (customer.city && advancedFilters.cities.includes(customer.city));
            const matchesState = advancedFilters.states.length === 0 || (customer.state && advancedFilters.states.includes(customer.state));
            // Filtro "Produto" = produto + unidade (ver productOptions).
            const matchesProduct = selectedProductKeys.size === 0 ||
                (customer.products ?? []).some(p => selectedProductKeys.has(productKey(p.name, p.unit)));

            const matchesValorMin = !advancedFilters.valorMin || customer.openAmount >= parseFloat(advancedFilters.valorMin);
            const matchesValorMax = !advancedFilters.valorMax || customer.openAmount <= parseFloat(advancedFilters.valorMax);
            const matchesDataInicio = !advancedFilters.dataInicio || !customer.oldestOverdueDueDate ||
                new Date(customer.oldestOverdueDueDate) >= new Date(advancedFilters.dataInicio);
            const matchesDataFim = !advancedFilters.dataFim || !customer.oldestOverdueDueDate ||
                new Date(customer.oldestOverdueDueDate) <= new Date(advancedFilters.dataFim);
            // Vencido = tem parcela em atraso (o backend só popula oldestOverdueDueDate
            // quando há installment OVERDUE).
            const matchesVencidos = !advancedFilters.somenteVencidos || !!customer.oldestOverdueDueDate;
            // Blacklist: padrão ('') mostra todos — ninguém deve perder cliente de
            // vista sem ter pedido para ocultar.
            const naBlacklist = !!customer.blacklistedAt;
            const matchesBlacklist =
                advancedFilters.blacklist === 'somente' ? naBlacklist
                : advancedFilters.blacklist === 'ocultar' ? !naBlacklist
                : true;

            // Plataforma (Provi, TMB, Hotmart): ver PLATFORM_OPTIONS em CustomerFilters.
            const soPlataforma = !!customer.onlyPlatformDebt;
            const matchesPlatform =
                advancedFilters.platform === 'somente' ? (customer.platforms?.length ?? 0) > 0
                : advancedFilters.platform === 'mostrar' ? true
                : !soPlataforma;

            return matchesPlatform && matchesSearch && matchesStatus && matchesTag && matchesCountry && matchesCity && matchesState && matchesProduct &&
                matchesValorMin && matchesValorMax && matchesDataInicio && matchesDataFim && matchesVencidos && matchesBlacklist;
        });
    }, [customers, searchTerm, advancedFilters, selectedProductKeys, isAntecipacao]);

    const cityOptions = useMemo(() => {
        const values = new Set<string>();
        customers.forEach(c => { if (c.city) values.add(c.city); });
        return Array.from(values).sort((a, b) => a.localeCompare(b, 'pt-BR'));
    }, [customers]);

    const stateOptions = useMemo(() => {
        const values = new Set<string>();
        customers.forEach(c => { if (c.state) values.add(c.state); });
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
        advancedFilters.cities.length > 0 ||
        advancedFilters.states.length > 0 ||
        advancedFilters.products.length > 0 ||
        !!advancedFilters.periodoInadimplencia ||
        !!advancedFilters.valorMin ||
        !!advancedFilters.valorMax ||
        !!advancedFilters.dataInicio ||
        !!advancedFilters.dataFim ||
        advancedFilters.somenteVencidos ||
        !!advancedFilters.blacklist ||
        // 'ocultar' é o padrão, não um filtro que a pessoa aplicou.
        advancedFilters.platform !== 'ocultar';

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

    // O detalhe alterou o cliente (hoje: blacklist). Atualiza o registro aberto na
    // hora e recarrega a lista em segundo plano, pra linha e filtro não ficarem
    // mostrando o estado anterior ao voltar.
    const handleCustomerChanged = (updated: Customer) => {
        setSelectedCustomer(updated);
        refreshCustomers().catch(() => {});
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
        // Nome, e-mail e telefone vêm da importação — dado de fora, que pode trazer
        // fórmula. downloadCsv neutraliza e escapa cada célula (lib/utils/csv.ts).
        downloadCsv(`${isAntecipacao ? 'antecipacao' : 'inadimplentes'}_${new Date().toISOString().split('T')[0]}.csv`, [
            ['Nome', 'Email', 'Telefone', 'CPF/CNPJ', 'Valor Devido', 'Tempo de Inadimplência', 'Status', 'Parcela em Atraso Mais Antiga'],
            ...filteredCustomers.map(c =>
                [c.name, c.email ?? '', c.phone ?? '', c.cpfCnpj ?? '', c.openAmount, `${getDaysOverdue(c.oldestOverdueDueDate)} dias`, c.status, c.oldestOverdueDueDate ?? '']
            ),
        ], ',');

        auditService.create({
            action: 'Exportar',
            module: 'devedores',
            details: isAntecipacao
                ? `Exportados ${filteredCustomers.length} alunos da Antecipação`
                : `Exportados ${filteredCustomers.length} inadimplentes`,
        });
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
            existingCustomers={allCustomers}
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
                    onCustomerChanged={handleCustomerChanged}
                    onAdvanceInstallments={isAntecipacao ? handleCreateNegotiation : undefined}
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
                mode={isAntecipacao ? 'antecipacao' : 'renegociacao'}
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
        <PageShell>
            {/* Header */}
            <PageBar className="mb-6 md:mb-8">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
                    <div>
                        <h1 className="text-black text-heading-xl mb-2">{isAntecipacao ? 'Antecipação' : 'Gestão de Inadimplentes'}</h1>
                        <p className="text-text-secondary text-body-md md:text-body-lg">
                            {isAntecipacao
                                ? 'Alunos em dia ou com renegociação em aberto que podem adiantar parcelas'
                                : 'Listagem e busca de alunos inadimplentes'}
                        </p>
                    </div>
                    <div className="flex gap-3">
                        {canExportFromModule(currentUser.role, 'customers') && (
                            <Button variant="outline" size="md" icon={Download} onClick={handleExport} className="flex-1 md:flex-initial">
                                <span className="hidden sm:inline">Exportar</span>
                                <span className="sm:hidden">Export</span>
                            </Button>
                        )}
                        {!isAntecipacao && canCreateInModule(currentUser.role, 'customers') && (
                            <Button variant="outline" size="md" icon={Upload} onClick={() => setShowImportModal(true)} className="flex-1 md:flex-initial">
                                <span className="hidden sm:inline">Importar</span>
                                <span className="sm:hidden">Import</span>
                            </Button>
                        )}
                        {!isAntecipacao && canCreateInModule(currentUser.role, 'customers') && (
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
                        label={isAntecipacao ? 'Total de Alunos' : 'Total de Inadimplentes'}
                        value={filteredCustomers.length}
                        icon={Users}
                        variant="default"
                        description={isAntecipacao
                            ? `${customers.length} no total`
                            : `${customers.filter(c => INADIMPLENTES_DEFAULT_STATUSES.includes(c.status)).length} inadimplentes ou em negociação na base`}
                    />
                    <StatCard
                        label="Valor Total em Aberto"
                        value={formatCurrency(filteredCustomers.reduce((sum, c) => sum + c.openAmount, 0))}
                        icon={DollarSign}
                        variant="danger"
                        description="Soma de todas as dívidas"
                    />
                    {isAntecipacao ? (
                        <StatCard
                            label="Em Dia"
                            value={filteredCustomers.filter(c => c.status === 'em_dia').length}
                            icon={CalendarCheck}
                            variant="default"
                            description={`${filteredCustomers.filter(c => c.status === 'em_negociacao').length} com renegociação em aberto`}
                        />
                    ) : (
                        <StatCard
                            label="Tempo Médio de Inadimplência"
                            value={`${Math.round(filteredCustomers.reduce((sum, c) => sum + getDaysOverdue(c.oldestOverdueDueDate), 0) / (filteredCustomers.length || 1))} dias`}
                            icon={AlertTriangle}
                            variant="warning"
                            description="Média geral"
                        />
                    )}
                </div>
            </PageBar>

            {/* flex-1 min-h-0: dá altura definida ao CustomerTable, que internamente
                fixa a barra de resultados e a paginação e rola só a tabela.
                Os filtros entram como slot DENTRO do card da tabela — antes eram um
                card separado logo acima, e ao expandir os avançados a lista era
                esmagada. Agora os avançados abrem em modal. */}
            <div className="flex-1 min-h-0">
            <CustomerTable
                filtersSlot={
                    <CustomerFilters
                        searchTerm={searchTerm}
                        onSearchChange={(term) => { setSearchTerm(term); setCurrentPage(1); }}
                        advancedFilters={advancedFilters}
                        onAdvancedFiltersChange={(filters) => { setAdvancedFilters(filters); setCurrentPage(1); }}
                        showAdvancedFilters={showAdvancedFilters}
                        onToggleAdvancedFilters={() => setShowAdvancedFilters(prev => !prev)}
                        onClearFilters={handleClearFilters}
                        hasActiveFilters={hasActiveFilters}
                        cityOptions={cityOptions}
                        stateOptions={stateOptions}
                        productOptions={productOptions}
                        statusValues={isAntecipacao ? ANTECIPACAO_STATUSES : undefined}
                    />
                }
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
            </div>

            {customerFormModal}

            {showImportModal && (
                <CustomerImportModal
                    onClose={() => setShowImportModal(false)}
                    onSuccess={refreshCustomers}
                />
            )}
        </PageShell>
    );
}
