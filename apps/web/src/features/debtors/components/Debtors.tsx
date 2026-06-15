'use client';

import { useState, useMemo, useEffect } from 'react';
import { User, Debtor, DebtorStatus } from '@/types';
import { getDebtors, setDebtors, getUsers, addActivityLog } from '@/utils/storage';
import { canCreateInModule, canEditInModule, canDeleteInModule, canExportFromModule } from '@/utils/permissions';
import { formatCurrency, formatDate, formatPhone, getStatusColor, getStatusLabel } from '@/utils/formatters';
import { Users, Plus, Download, Search, X, Filter, Eye, Pencil, Trash2, FileText, ChevronLeft, ChevronRight, Edit2, FilterX, DollarSign, TrendingUp, AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { StatCard } from '@/components/ui/StatCard';
import { EmptyState } from '@/components/ui/EmptyState';
import { Modal, ModalFooter } from '@/components/ui/Modal';
import { FloatingLabelInput, FloatingLabelSelect } from '@/components/ui/FloatingLabelInput';
import { FloatingLabelCurrencyInput } from '@/components/ui/CurrencyInput';
import { MultiSelect } from '@/components/ui/MultiSelect';
import { FilterCard, FilterSection, FilterGrid } from '@/components/ui/FilterCard';
import { DebtorDetail } from '@/features/debtors/components/DebtorDetail';
import { CreateNegotiation } from '@/features/negotiations/components/CreateNegotiation';
import { PaymentLinks } from '@/features/payments/components/PaymentLinks';
import { DebtorModal } from '@/features/debtors/components/DebtorModal';
import { DateRangePicker } from '@/components/ui/DateRangePicker';

interface DebtorsProps {
  currentUser: User;
  selectedDebtorId?: string | null;
  openPaymentLinksForDebtor?: string | null;
  createNegotiationForDebtor?: string | null;
  onClearSelection?: () => void;
}

// Mock data for filters
const PRODUCTS = ['Tribo', 'Aldeia', 'Upgrade'];
const PAYMENT_METHODS = ['Asaas', 'Boleto', 'Cartão de Crédito', 'PayPal', 'CC Recorrente', 'Meios Alternativos', 'Outros'];
const TAGS = ['A pagar', 'Recente', 'Blacklist'];
const COUNTRIES = ['Brasil', 'Portugal', 'Angola', 'Moçambique', 'Cabo Verde'];
const STATUS_OPTIONS = [
  { value: 'ativo', label: 'Inadimplente' },
  { value: 'em_negociacao', label: 'Em Negociação' },
  { value: 'acordado', label: 'Parcialmente Pago' },
  { value: 'quitado', label: 'Adimplente' },
];

export function Debtors({ currentUser, selectedDebtorId, openPaymentLinksForDebtor, createNegotiationForDebtor, onClearSelection }: DebtorsProps) {
  const [debtors, setDebtorsState] = useState<Debtor[]>(getDebtors());
  const [showModal, setShowModal] = useState(false);
  const [showDetailView, setShowDetailView] = useState(false);
  const [showCreateNegotiation, setShowCreateNegotiation] = useState(false);
  const [showPaymentLinks, setShowPaymentLinks] = useState(false);
  const [selectedNegotiationId, setSelectedNegotiationId] = useState<string | null>(null);
  const [selectedDebtor, setSelectedDebtor] = useState<Debtor | null>(null);
  const [editingDebtor, setEditingDebtor] = useState<Debtor | null>(null);
  const [editingFromDetail, setEditingFromDetail] = useState(false);

  // Auto-open debtor detail if selectedDebtorId is provided
  useEffect(() => {
    if (selectedDebtorId) {
      const debtor = debtors.find(d => d.id === selectedDebtorId);
      if (debtor) {
        setSelectedDebtor(debtor);
        setShowDetailView(true);
      }
    }
  }, [selectedDebtorId, debtors]);

  // Auto-open payment links if openPaymentLinksForDebtor is provided
  useEffect(() => {
    if (openPaymentLinksForDebtor) {
      const debtor = debtors.find(d => d.id === openPaymentLinksForDebtor);
      if (debtor) {
        setSelectedDebtor(debtor);
        setShowDetailView(false);
        setShowPaymentLinks(true);
      }
    }
  }, [openPaymentLinksForDebtor, debtors]);

  // Auto-open create negotiation if createNegotiationForDebtor is provided
  useEffect(() => {
    if (createNegotiationForDebtor) {
      const debtor = debtors.find(d => d.id === createNegotiationForDebtor);
      if (debtor) {
        setSelectedDebtor(debtor);
        setShowDetailView(false);
        setShowCreateNegotiation(true);
      }
    }
  }, [createNegotiationForDebtor, debtors]);

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(25);

  // Search filter (unified)
  const [searchTerm, setSearchTerm] = useState('');

  // Advanced filters visibility
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);

  // Advanced filters
  const [advancedFilters, setAdvancedFilters] = useState({
    status: [] as string[],
    produtos: [] as string[],
    formasPagamento: [] as string[],
    etiquetas: [] as string[],
    paises: [] as string[],
    ultimaAtualizacao: '',
    periodoInadimplencia: '',
    valorMin: '',
    valorMax: '',
    dataInicio: '',
    dataFim: '',
  });

  const [formData, setFormData] = useState({
    name: '',
    cpfCnpj: '',
    email: '',
    phone: '',
    address: '',
    city: '',
    state: '',
    zipCode: '',
    debtAmount: '',
    debtDate: '',
    status: 'ativo' as DebtorStatus,
    product: '',
    tag: '',
    country: '',
    seller: '',
    profession: '',
    notes: '',
    // Novos campos
    originalPurchaseAmount: '',
    purchaseDate: '',
    paymentMethod: '',
    originalInstallments: '',
    installmentAmount: '',
    defaultStartDate: '',
    paidInstallments: '',
    accruedInterest: '',
    penalties: '',
  });

  // Get all users for seller filter
  const allUsers = getUsers();
  const sellers = allUsers.filter(u => u.role === 'admin' || u.role === 'gestor' || u.role === 'operador');

  // Calculate days since debt date
  const getDaysOverdue = (debtDate: string): number => {
    if (!debtDate) return 0;
    const today = new Date();
    const debt = new Date(debtDate);
    if (isNaN(debt.getTime())) return 0;
    const diffTime = Math.abs(today.getTime() - debt.getTime());
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return diffDays;
  };

  // Filtered debtors
  const filteredDebtors = useMemo(() => {
    return debtors.filter(debtor => {
      // Search filter
      const matchesSearch = !searchTerm ||
        debtor.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        debtor.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
        debtor.phone.includes(searchTerm) ||
        debtor.cpfCnpj.includes(searchTerm);

      // Advanced filters
      const matchesStatus = advancedFilters.status.length === 0 ||
        advancedFilters.status.includes(debtor.status);
      const matchesProduto = advancedFilters.produtos.length === 0 ||
        (debtor.product && advancedFilters.produtos.includes(debtor.product));
      const matchesEtiqueta = advancedFilters.etiquetas.length === 0 ||
        (debtor.tag && advancedFilters.etiquetas.includes(debtor.tag));
      const matchesPais = advancedFilters.paises.length === 0 ||
        (debtor.country && advancedFilters.paises.includes(debtor.country));

      // Período de inadimplência
      let matchesPeriodo = true;
      if (advancedFilters.periodoInadimplencia) {
        const daysOverdue = getDaysOverdue(debtor.debtDate);
        const periodo = parseInt(advancedFilters.periodoInadimplencia);
        matchesPeriodo = daysOverdue >= periodo;
      }

      // Valor da dívida
      const matchesValorMin = !advancedFilters.valorMin ||
        debtor.debtAmount >= parseFloat(advancedFilters.valorMin);
      const matchesValorMax = !advancedFilters.valorMax ||
        debtor.debtAmount <= parseFloat(advancedFilters.valorMax);

      // Data range
      const matchesDataInicio = !advancedFilters.dataInicio ||
        new Date(debtor.debtDate) >= new Date(advancedFilters.dataInicio);
      const matchesDataFim = !advancedFilters.dataFim ||
        new Date(debtor.debtDate) <= new Date(advancedFilters.dataFim);

      return matchesSearch &&
        matchesStatus && matchesProduto && matchesEtiqueta && matchesPais &&
        matchesPeriodo && matchesValorMin && matchesValorMax &&
        matchesDataInicio && matchesDataFim;
    });
  }, [debtors, searchTerm, advancedFilters]);

  // Paginated debtors
  const paginatedDebtors = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    const endIndex = startIndex + itemsPerPage;
    return filteredDebtors.slice(startIndex, endIndex);
  }, [filteredDebtors, currentPage, itemsPerPage]);

  const totalPages = Math.ceil(filteredDebtors.length / itemsPerPage);

  const handleClearFilters = () => {
    setSearchTerm('');
    setAdvancedFilters({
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
    });
    setCurrentPage(1);
  };

  const applyAdvancedFilters = () => {
    setCurrentPage(1);
  };

  const handleApplyFilters = () => {
    setCurrentPage(1);
  };

  const handleCreate = () => {
    setEditingDebtor(null);
    setFormData({
      name: '',
      cpfCnpj: '',
      email: '',
      phone: '',
      address: '',
      city: '',
      state: '',
      zipCode: '',
      debtAmount: '',
      debtDate: '',
      status: 'ativo',
      product: '',
      tag: '',
      country: '',
      seller: '',
      profession: '',
      notes: '',
      // Novos campos
      originalPurchaseAmount: '',
      purchaseDate: '',
      paymentMethod: '',
      originalInstallments: '',
      installmentAmount: '',
      defaultStartDate: '',
      paidInstallments: '',
      accruedInterest: '',
      penalties: '',
    });
    setShowModal(true);
  };

  const handleEdit = (debtor: Debtor) => {
    setEditingDebtor(debtor);
    setFormData({
      name: debtor.name,
      cpfCnpj: debtor.cpfCnpj,
      email: debtor.email,
      phone: debtor.phone,
      address: debtor.address,
      city: debtor.city,
      state: debtor.state,
      zipCode: debtor.zipCode,
      debtAmount: debtor.debtAmount.toString(),
      debtDate: debtor.debtDate,
      status: debtor.status,
      product: debtor.product || '',
      tag: debtor.tag || '',
      country: debtor.country || '',
      seller: debtor.seller || '',
      profession: debtor.profession || '',
      notes: debtor.notes || '',
      // Novos campos
      originalPurchaseAmount: debtor.originalPurchaseAmount ? debtor.originalPurchaseAmount.toString() : '',
      purchaseDate: debtor.purchaseDate || '',
      paymentMethod: debtor.paymentMethod || '',
      originalInstallments: debtor.originalInstallments ? debtor.originalInstallments.toString() : '',
      installmentAmount: debtor.installmentAmount ? debtor.installmentAmount.toString() : '',
      defaultStartDate: debtor.defaultStartDate || '',
      paidInstallments: debtor.paidInstallments ? debtor.paidInstallments.toString() : '',
      accruedInterest: debtor.accruedInterest ? debtor.accruedInterest.toString() : '',
      penalties: debtor.penalties ? debtor.penalties.toString() : '',
    });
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
    setDebtorsState(getDebtors());
    if (onClearSelection) {
      onClearSelection();
    }
  };

  const handleEditFromDetail = (debtor: Debtor) => {
    setShowDetailView(false);
    handleEdit(debtor);
    setEditingFromDetail(true);
  };

  const handleCreateNegotiation = (debtor: Debtor) => {
    setSelectedDebtor(debtor);
    setShowDetailView(false);
    setShowCreateNegotiation(true);
  };

  const handleBackFromNegotiation = () => {
    setShowCreateNegotiation(false);
    setSelectedDebtor(null);
    setDebtorsState(getDebtors());
    if (onClearSelection) {
      onClearSelection();
    }
  };

  const handleShowPaymentLinks = (debtor: Debtor) => {
    setSelectedDebtor(debtor);
    setShowDetailView(false);
    setShowPaymentLinks(true);
  };

  const handleBackFromPaymentLinks = () => {
    setShowPaymentLinks(false);
    if (selectedDebtor) {
      setShowDetailView(true);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (editingDebtor) {
      const updatedDebtors = debtors.map(d =>
        d.id === editingDebtor.id
          ? {
            ...d,
            ...formData,
            debtAmount: parseFloat(formData.debtAmount),
            product: formData.product || undefined,
            tag: formData.tag || undefined,
            country: formData.country || undefined,
            seller: formData.seller || undefined,
            profession: formData.profession || undefined,
            updatedAt: new Date().toISOString(),
            // Novos campos
            originalPurchaseAmount: formData.originalPurchaseAmount ? parseFloat(formData.originalPurchaseAmount) : undefined,
            purchaseDate: formData.purchaseDate || undefined,
            paymentMethod: formData.paymentMethod || undefined,
            originalInstallments: formData.originalInstallments ? parseInt(formData.originalInstallments) : undefined,
            installmentAmount: formData.installmentAmount ? parseFloat(formData.installmentAmount) : undefined,
            defaultStartDate: formData.defaultStartDate || undefined,
            paidInstallments: formData.paidInstallments ? parseInt(formData.paidInstallments) : undefined,
            accruedInterest: formData.accruedInterest ? parseFloat(formData.accruedInterest) : undefined,
            penalties: formData.penalties ? parseFloat(formData.penalties) : undefined,
          }
          : d
      );
      setDebtors(updatedDebtors);
      setDebtorsState(updatedDebtors);

      addActivityLog({
        userId: currentUser.id,
        userName: currentUser.name,
        action: 'Editar',
        module: 'inadimplentes',
        entityId: editingDebtor.id,
        details: `Editado inadimplente: ${formData.name}`,
      });

      // If editing from detail view, return to detail view
      if (editingFromDetail) {
        const updatedDebtor = updatedDebtors.find(d => d.id === editingDebtor.id);
        if (updatedDebtor) {
          setSelectedDebtor(updatedDebtor);
          setShowDetailView(true);
        }
        setEditingFromDetail(false);
      }
    } else {
      const newDebtor: Debtor = {
        id: `debtor_${Date.now()}`,
        ...formData,
        debtAmount: parseFloat(formData.debtAmount),
        product: formData.product || undefined,
        tag: formData.tag || undefined,
        country: formData.country || undefined,
        seller: formData.seller || undefined,
        profession: formData.profession || undefined,
        createdBy: currentUser.id,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        // Novos campos
        originalPurchaseAmount: formData.originalPurchaseAmount ? parseFloat(formData.originalPurchaseAmount) : undefined,
        purchaseDate: formData.purchaseDate || undefined,
        paymentMethod: formData.paymentMethod || undefined,
        originalInstallments: formData.originalInstallments ? parseInt(formData.originalInstallments) : undefined,
        installmentAmount: formData.installmentAmount ? parseFloat(formData.installmentAmount) : undefined,
        defaultStartDate: formData.defaultStartDate || undefined,
        paidInstallments: formData.paidInstallments ? parseInt(formData.paidInstallments) : undefined,
        accruedInterest: formData.accruedInterest ? parseFloat(formData.accruedInterest) : undefined,
        penalties: formData.penalties ? parseFloat(formData.penalties) : undefined,
      };
      const updatedDebtors = [...debtors, newDebtor];
      setDebtors(updatedDebtors);
      setDebtorsState(updatedDebtors);

      addActivityLog({
        userId: currentUser.id,
        userName: currentUser.name,
        action: 'Criar',
        module: 'inadimplentes',
        entityId: newDebtor.id,
        details: `Criado novo inadimplente: ${newDebtor.name}`,
      });
    }

    setShowModal(false);
  };

  const handleExport = () => {
    const csvContent = [
      ['Nome', 'Email', 'Telefone', 'CPF/CNPJ', 'Valor Devido', 'Tempo de Inadimplência', 'Status', 'Data da Dívida'].join(','),
      ...filteredDebtors.map(d =>
        [
          d.name,
          d.email,
          d.phone,
          d.cpfCnpj,
          d.debtAmount,
          `${getDaysOverdue(d.debtDate)} dias`,
          d.status,
          d.debtDate
        ].join(',')
      )
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `inadimplentes_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();

    addActivityLog({
      userId: currentUser.id,
      userName: currentUser.name,
      action: 'Exportar',
      module: 'inadimplentes',
      details: `Exportados ${filteredDebtors.length} inadimplentes`,
    });
  };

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
              <Button
                variant="outline"
                size="md"
                icon={Download}
                onClick={handleExport}
                className="flex-1 md:flex-initial"
              >
                <span className="hidden sm:inline">Exportar</span>
                <span className="sm:hidden">Export</span>
              </Button>
            )}
            {canCreateInModule(currentUser.role, 'debtors') && (
              <Button
                variant="primary"
                size="md"
                icon={Plus}
                onClick={handleCreate}
                className="flex-1 md:flex-initial"
              >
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
            value={formatCurrency(filteredDebtors.reduce((sum, d) => sum + d.debtAmount, 0))}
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

      {/* Filters Section */}
      <div className="bg-white rounded-lg shadow mb-6">
        {/* Search Bar */}
        <div className="p-4 md:p-6">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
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
              className="whitespace-nowrap"
            >
              <span className="hidden sm:inline">Filtros Avançados</span>
              <span className="sm:hidden">Filtros</span>
            </Button>
            <button
              onClick={handleClearFilters}
              disabled={!searchTerm &&
                advancedFilters.status.length === 0 &&
                advancedFilters.produtos.length === 0 &&
                advancedFilters.etiquetas.length === 0 &&
                advancedFilters.paises.length === 0 &&
                !advancedFilters.periodoInadimplencia &&
                !advancedFilters.valorMin &&
                !advancedFilters.valorMax &&
                !advancedFilters.dataInicio &&
                !advancedFilters.dataFim}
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
              {/* Row 1: Status, Produto, Forma de Pagamento */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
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
                    setAdvancedFilters({ ...advancedFilters, status: statusValues });
                  }}
                  placeholder="Todos os status"
                />

                <MultiSelect
                  label="Produto"
                  options={PRODUCTS}
                  selectedValues={advancedFilters.produtos}
                  onChange={(values) => setAdvancedFilters({ ...advancedFilters, produtos: values })}
                  placeholder="Todos os produtos"
                />

                <MultiSelect
                  label="Forma de Pagamento"
                  options={PAYMENT_METHODS}
                  selectedValues={advancedFilters.formasPagamento}
                  onChange={(values) => setAdvancedFilters({ ...advancedFilters, formasPagamento: values })}
                  placeholder="Todas as formas"
                />
              </div>

              {/* Row 2: País, Etiqueta, Última Atualização */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                <MultiSelect
                  label="País"
                  options={COUNTRIES}
                  selectedValues={advancedFilters.paises}
                  onChange={(values) => setAdvancedFilters({ ...advancedFilters, paises: values })}
                  placeholder="Todos os países"
                />

                <MultiSelect
                  label="Etiqueta"
                  options={TAGS}
                  selectedValues={advancedFilters.etiquetas}
                  onChange={(values) => setAdvancedFilters({ ...advancedFilters, etiquetas: values })}
                  placeholder="Todas as etiquetas"
                />

                <FloatingLabelSelect
                  label="Última Atualização"
                  value={advancedFilters.ultimaAtualizacao}
                  onChange={(e) => setAdvancedFilters({ ...advancedFilters, ultimaAtualizacao: e.target.value })}
                >
                  <option value=""></option>
                  <option value="qualquer">Qualquer período</option>
                  <option value="15">Últimos 15 dias</option>
                  <option value="30">Últimos 30 dias</option>
                  <option value="60">Últimos 60 dias</option>
                  <option value="90">Últimos 90 dias</option>
                </FloatingLabelSelect>
              </div>

              {/* Row 3: Período de Inadimplência, Faixa de Valor, Aplicar Filtros */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                <FloatingLabelSelect
                  label="Período de Inadimplência"
                  value={advancedFilters.periodoInadimplencia}
                  onChange={(e) => setAdvancedFilters({ ...advancedFilters, periodoInadimplencia: e.target.value })}
                >
                  <option value=""></option>
                  <option value="30">1 mês</option>
                  <option value="90">3 meses</option>
                  <option value="180">6 meses</option>
                  <option value="365">1 ano</option>
                </FloatingLabelSelect>

                <div className="grid grid-cols-2 gap-2">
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

                <div className="flex items-end">
                  <Button
                    variant="primary"
                    icon={Filter}
                    onClick={applyAdvancedFilters}
                    className="w-full h-12"
                  >
                    Aplicar Filtros
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Pagination Info and Controls */}
      <div className="mb-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <p className="text-gray-600 text-sm">
          Exibindo <span className="font-semibold text-gray-900">{paginatedDebtors.length}</span> de <span className="font-semibold text-gray-900">{filteredDebtors.length}</span> resultado(s)
        </p>
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <label className="text-gray-600 text-sm whitespace-nowrap">Itens por página:</label>
          <select
            value={itemsPerPage}
            onChange={(e) => {
              setItemsPerPage(Number(e.target.value));
              setCurrentPage(1);
            }}
            className="px-3 py-1.5 border border-gray-300 rounded-md bg-white text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#0066ff] focus:border-transparent text-sm"
          >
            <option value={10}>10</option>
            <option value={25}>25</option>
            <option value={50}>50</option>
            <option value={100}>100</option>
          </select>
        </div>
      </div>

      {/* Desktop Table - Hidden on mobile */}
      <div className="hidden lg:block bg-white rounded-lg shadow overflow-hidden mb-6">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-white border-b border-gray-200">
              <tr>
                <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase tracking-wider">Status Atual</th>
                <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase tracking-wider">Nome do Aluno</th>
                <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase tracking-wider">Email</th>
                <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase tracking-wider">Telefone</th>
                <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase tracking-wider">Valor Atualizado</th>
                <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase tracking-wider">Vencido Há</th>
                <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase tracking-wider">Última Atualização</th>
                <th className="px-6 py-3 text-center text-gray-700 text-xs uppercase tracking-wider">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {paginatedDebtors.map(debtor => (
                <tr key={debtor.id} className="hover:bg-gray-50">
                  <td className="px-6 py-4">
                    <span className={`px-3 py-1 rounded-full text-sm ${getStatusColor(debtor.status)}`}>
                      {getStatusLabel(debtor.status)}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-gray-900">{debtor.name}</td>
                  <td className="px-6 py-4 text-gray-600">{debtor.email}</td>
                  <td className="px-6 py-4 text-gray-600">{formatPhone(debtor.phone)}</td>
                  <td className="px-6 py-4 text-gray-900">{formatCurrency(debtor.debtAmount)}</td>
                  <td className="px-6 py-4 text-gray-600">{getDaysOverdue(debtor.debtDate)} dias</td>
                  <td className="px-6 py-4 text-gray-600">{formatDate(debtor.updatedAt)}</td>
                  <td className="px-6 py-4">
                    <div className="flex items-center justify-center gap-2">
                      <button
                        onClick={() => handleViewDetails(debtor)}
                        className="p-2 text-[#0066ff] hover:bg-blue-50 rounded-lg"
                        title="Abrir Perfil"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile Cards - Hidden on desktop */}
      <div className="lg:hidden space-y-4 mb-6">
        {paginatedDebtors.map(debtor => (
          <div key={debtor.id} className="bg-white rounded-lg shadow p-4">
            <div className="flex items-start justify-between mb-3">
              <div className="flex-1">
                <h3 className="font-semibold text-gray-900 mb-1">{debtor.name}</h3>
                <span className={`inline-block px-2 py-1 rounded-full text-xs ${getStatusColor(debtor.status)}`}>
                  {getStatusLabel(debtor.status)}
                </span>
              </div>
              <button
                onClick={() => handleViewDetails(debtor)}
                className="p-2 text-[#0066ff] hover:bg-blue-50 rounded-lg ml-2"
                title="Abrir Perfil"
              >
                <Eye className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-500">Email:</span>
                <span className="text-gray-900 truncate ml-2">{debtor.email}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Telefone:</span>
                <span className="text-gray-900">{formatPhone(debtor.phone)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Valor:</span>
                <span className="text-gray-900 font-semibold">{formatCurrency(debtor.debtAmount)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Vencido há:</span>
                <span className="text-gray-900">{getDaysOverdue(debtor.debtDate)} dias</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Última atualização:</span>
                <span className="text-gray-900">{formatDate(debtor.updatedAt)}</span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2">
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

      {/* Create/Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-5xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6">
              <h2 className="text-gray-900 mb-6">
                {editingDebtor ? 'Editar inadimplente' : 'Criar inadimplente'}
              </h2>

              <form onSubmit={handleSubmit} className="space-y-6">
                {/* Seção 1: Informações da Dívida */}
                <div>
                  <h3 className="text-gray-700 mb-4">Informações da Dívida</h3>
                  <div className="grid grid-cols-3 gap-4">
                    <FloatingLabelInput
                      label="Data da Dívida"
                      type="date"
                      value={formData.debtDate}
                      onChange={(e) => setFormData({ ...formData, debtDate: e.target.value })}
                      required
                      disabled={!!editingDebtor}
                    />
                    <FloatingLabelCurrencyInput
                      label="Valor da Dívida"
                      value={formData.debtAmount}
                      onChange={(value) => setFormData({ ...formData, debtAmount: value })}
                      required
                      disabled={!!editingDebtor}
                    />
                    <FloatingLabelSelect
                      label="Produto"
                      value={formData.product}
                      onChange={(e) => setFormData({ ...formData, product: e.target.value })}
                      disabled={!!editingDebtor}
                    >
                      <option value=""></option>
                      {PRODUCTS.map(product => (
                        <option key={product} value={product}>{product}</option>
                      ))}
                    </FloatingLabelSelect>
                  </div>
                  <div className="grid grid-cols-3 gap-4 mt-4">
                    <FloatingLabelSelect
                      label="Etiqueta"
                      value={formData.tag}
                      onChange={(e) => setFormData({ ...formData, tag: e.target.value })}
                      disabled={!!editingDebtor}
                    >
                      <option value=""></option>
                      {TAGS.map(tag => (
                        <option key={tag} value={tag}>{tag}</option>
                      ))}
                    </FloatingLabelSelect>
                    <FloatingLabelSelect
                      label="Status"
                      value={formData.status}
                      onChange={(e) => setFormData({ ...formData, status: e.target.value as DebtorStatus })}
                      required
                      disabled={!!editingDebtor}
                    >
                      <option value=""></option>
                      <option value="ativo">Inadimplente</option>
                      <option value="em_negociacao">Em Negociação</option>
                      <option value="acordado">Parcialmente Pago</option>
                      <option value="quitado">Adimplente</option>
                      <option value="inativo">Inativo</option>
                    </FloatingLabelSelect>
                    <FloatingLabelSelect
                      label="Vendedor"
                      value={formData.seller}
                      onChange={(e) => setFormData({ ...formData, seller: e.target.value })}
                      disabled={!!editingDebtor}
                    >
                      <option value=""></option>
                      {sellers.map(seller => (
                        <option key={seller.id} value={seller.name}>{seller.name}</option>
                      ))}
                    </FloatingLabelSelect>
                  </div>
                </div>

                {/* Seção 2: Dados do Aluno */}
                <div>
                  <h3 className="text-gray-700 mb-4">Dados do Aluno</h3>
                  <div className="grid grid-cols-2 gap-4">
                    <FloatingLabelInput
                      label="Nome Completo"
                      type="text"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      required
                    />
                    <FloatingLabelInput
                      label="E-mail"
                      type="email"
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      required
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4 mt-4">
                    <FloatingLabelInput
                      label="CPF/CNPJ"
                      type="text"
                      value={formData.cpfCnpj}
                      onChange={(e) => setFormData({ ...formData, cpfCnpj: e.target.value })}
                      required
                      disabled={!!editingDebtor}
                    />
                    <FloatingLabelInput
                      label="Telefone"
                      type="tel"
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      required
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-4 mt-4">
                    <FloatingLabelInput
                      label="Profissão"
                      type="text"
                      value={formData.profession}
                      onChange={(e) => setFormData({ ...formData, profession: e.target.value })}
                    />
                  </div>
                </div>

                {/* Seção 3: Endereço */}
                <div>
                  <h3 className="text-gray-700 mb-4">Endereço</h3>
                  <div className="grid grid-cols-1 gap-4">
                    <FloatingLabelInput
                      label="Endereço"
                      type="text"
                      value={formData.address}
                      onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                      required
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-4 mt-4">
                    <FloatingLabelInput
                      label="Cidade"
                      type="text"
                      value={formData.city}
                      onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                      required
                    />
                    <FloatingLabelInput
                      label="Estado"
                      type="text"
                      value={formData.state}
                      onChange={(e) => setFormData({ ...formData, state: e.target.value })}
                      required
                    />
                    <FloatingLabelInput
                      label="CEP"
                      type="text"
                      value={formData.zipCode}
                      onChange={(e) => setFormData({ ...formData, zipCode: e.target.value })}
                      required
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-4 mt-4">
                    <FloatingLabelSelect
                      label="País de Operação Fiscal"
                      value={formData.country}
                      onChange={(e) => setFormData({ ...formData, country: e.target.value })}
                    >
                      <option value=""></option>
                      {COUNTRIES.map(country => (
                        <option key={country} value={country}>{country}</option>
                      ))}
                    </FloatingLabelSelect>
                  </div>
                </div>

                {/* Seção 4: Detalhes da Compra */}
                <div>
                  <h3 className="text-gray-700 mb-4">Detalhes da Compra</h3>
                  <div className="grid grid-cols-3 gap-4">
                    <FloatingLabelCurrencyInput
                      label="Valor Original da Compra"
                      value={formData.originalPurchaseAmount}
                      onChange={(value) => setFormData({ ...formData, originalPurchaseAmount: value })}
                      required
                    />
                    <FloatingLabelInput
                      label="Data da Compra"
                      type="date"
                      value={formData.purchaseDate}
                      onChange={(e) => setFormData({ ...formData, purchaseDate: e.target.value })}
                      required
                    />
                    <FloatingLabelSelect
                      label="Método de Pagamento"
                      value={formData.paymentMethod}
                      onChange={(e) => setFormData({ ...formData, paymentMethod: e.target.value })}
                    >
                      <option value=""></option>
                      {PAYMENT_METHODS.map(method => (
                        <option key={method} value={method}>{method}</option>
                      ))}
                    </FloatingLabelSelect>
                  </div>
                  <div className="grid grid-cols-3 gap-4 mt-4">
                    <FloatingLabelInput
                      label="Número de Parcelas Originais"
                      type="number"
                      value={formData.originalInstallments}
                      onChange={(e) => setFormData({ ...formData, originalInstallments: e.target.value })}
                      required
                    />
                    <FloatingLabelCurrencyInput
                      label="Valor da Parcela"
                      value={formData.installmentAmount}
                      onChange={(value) => setFormData({ ...formData, installmentAmount: value })}
                      required
                    />
                    <FloatingLabelInput
                      label="Data de Início das Parcelas"
                      type="date"
                      value={formData.defaultStartDate}
                      onChange={(e) => setFormData({ ...formData, defaultStartDate: e.target.value })}
                      required
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-4 mt-4">
                    <FloatingLabelInput
                      label="Parcelas Pagas"
                      type="number"
                      value={formData.paidInstallments}
                      onChange={(e) => setFormData({ ...formData, paidInstallments: e.target.value })}
                      required
                    />
                    <FloatingLabelCurrencyInput
                      label="Juros Acumulados"
                      value={formData.accruedInterest}
                      onChange={(value) => setFormData({ ...formData, accruedInterest: value })}
                      required
                    />
                    <FloatingLabelCurrencyInput
                      label="Multas"
                      value={formData.penalties}
                      onChange={(value) => setFormData({ ...formData, penalties: value })}
                      required
                    />
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex gap-3 justify-end pt-4 border-t">
                  <Button
                    type="button"
                    variant="outline"
                    icon={X}
                    onClick={() => {
                      if (editingFromDetail && editingDebtor) {
                        setShowModal(false);
                        setSelectedDebtor(editingDebtor);
                        setShowDetailView(true);
                        setEditingFromDetail(false);
                      } else {
                        setShowModal(false);
                      }
                    }}
                  >
                    Cancelar
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    icon={Download}
                  >
                    {editingDebtor ? 'Salvar' : 'Criar inadimplente'}
                  </Button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
