'use client';

import { useState, useEffect, useMemo } from 'react';
import { User, Debtor, Negotiation, NegotiationInstallment, Installment, InstallmentStatus, Receipt } from '@/types';
import { getDebtors, setDebtors, getNegotiations, setNegotiations, addActivityLog, getReceipts, setReceipts, getUsers } from '@/utils/storage';
import { canEditInModule } from '@/utils/permissions';
import { formatCurrency, formatDate, formatPhone, formatCPFCNPJ, getStatusColor, getStatusLabel } from '@/utils/formatters';
import { ArrowLeft, Edit2, FileText, CheckCircle, ChevronDown, ChevronUp, Link as LinkIcon, Upload, Eye, Plus, X, Download, Search } from 'lucide-react';
import { Button } from '@/components/ui/Button';

interface DebtorDetailProps {
  debtor: Debtor;
  currentUser: User;
  onBack: () => void;
  onEdit: (debtor: Debtor) => void;
  onCreateNegotiation?: (debtor: Debtor) => void;
  onShowPaymentLinks?: (debtor: Debtor) => void;
}

export function DebtorDetail({ debtor, currentUser, onBack, onEdit, onCreateNegotiation, onShowPaymentLinks }: DebtorDetailProps) {
  const [showNotesModal, setShowNotesModal] = useState(false);
  const [showInstallmentsSection, setShowInstallmentsSection] = useState(false);
  const [showDebtSection, setShowDebtSection] = useState(true);
  const [expandedNegotiations, setExpandedNegotiations] = useState<string[]>([]);
  const [notes, setNotes] = useState(debtor.notes || '');
  const [newNote, setNewNote] = useState('');
  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [selectedInstallment, setSelectedInstallment] = useState<NegotiationInstallment | null>(null);
  const [selectedNegotiationId, setSelectedNegotiationId] = useState<string>('');
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [filePreview, setFilePreview] = useState<string>('');
  const [viewingReceipt, setViewingReceipt] = useState<Receipt | null>(null);
  const [showViewReceiptModal, setShowViewReceiptModal] = useState(false);
  const [searchNotes, setSearchNotes] = useState('');
  const [activeTab, setActiveTab] = useState<'active' | 'history'>('active');
  const [visibleNotesCount, setVisibleNotesCount] = useState(6);
  const [expandedNoteIndex, setExpandedNoteIndex] = useState<number | null>(null);
  const [showConfirmReceiptModal, setShowConfirmReceiptModal] = useState(false);
  const [forceUpdate, setForceUpdate] = useState(0);
  const [showManualApprovalModal, setShowManualApprovalModal] = useState(false);
  const [installmentForApproval, setInstallmentForApproval] = useState<NegotiationInstallment | null>(null);
  const [negotiationIdForApproval, setNegotiationIdForApproval] = useState<string>('');

  // Get negotiations for this debtor
  const negotiations = getNegotiations().filter(n => n.debtorId === debtor.id);

  // Calculate days overdue
  const getDaysOverdue = (debtDate: string): number => {
    if (!debtDate) return 0;
    const today = new Date();
    const debt = new Date(debtDate);
    if (isNaN(debt.getTime())) return 0;
    const diffTime = Math.abs(today.getTime() - debt.getTime());
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return diffDays;
  };

  // Calculate installment statistics
  const installmentStats = useMemo(() => {
    if (!debtor.installments || debtor.installments.length === 0) {
      return {
        totalOriginal: debtor.debtAmount,
        totalPaid: 0,
        totalPending: debtor.debtAmount,
        totalOverdue: 0,
        pendingCount: 0,
        paidCount: 0,
        overdueCount: 0,
        totalFees: 0,
        totalFines: 0,
      };
    }

    const paid = debtor.installments.filter(i => i.status === 'pago');
    const pending = debtor.installments.filter(i => i.status === 'pendente');
    const overdue = debtor.installments.filter(i => i.status === 'atrasado');

    const totalPaid = paid.reduce((sum, i) => sum + i.valor, 0);
    const totalPending = pending.reduce((sum, i) => sum + i.valor, 0);
    const totalOverdue = overdue.reduce((sum, i) => sum + i.valor, 0);
    const totalFees = debtor.installments.reduce((sum, i) => sum + i.juros, 0);
    const totalFines = debtor.installments.reduce((sum, i) => sum + i.multa, 0);

    return {
      totalOriginal: debtor.debtAmount,
      totalPaid,
      totalPending,
      totalOverdue,
      pendingCount: pending.length,
      paidCount: paid.length,
      overdueCount: overdue.length,
      totalFees,
      totalFines,
    };
  }, [debtor.installments, debtor.debtAmount]);

  // Get minimum negotiation value available
  const minNegotiationValue = useMemo(() => {
    if (negotiations.length === 0) return debtor.debtAmount * 0.7; // 30% discount
    return Math.min(...negotiations.map(n => n.proposedAmount));
  }, [negotiations, debtor.debtAmount]);

  // Calculate current debt (with fees and fines)
  const currentDebt = useMemo(() => {
    // Sum only pending and overdue installments (not paid ones)
    const unpaidInstallments = debtor.installments?.filter(i => i.status !== 'pago') || [];
    return unpaidInstallments.reduce((sum, i) => sum + (i.valor || 0), 0);
  }, [debtor.installments]);

  // Check if can mark as paid
  const canMarkAsPaid = useMemo(() => {
    // Can mark as paid if all negotiations have remainingBalance = 0
    if (negotiations.length === 0) return installmentStats.totalPending === 0;
    return negotiations.every(n => (n.remainingBalance || n.proposedAmount) === 0);
  }, [negotiations, installmentStats]);

  const handleMarkAsPaid = () => {
    if (!canMarkAsPaid) return;
    if (!confirm('Tem certeza que deseja marcar este aluno como adimplente?')) return;

    const debtors = getDebtors();
    const updatedDebtors = debtors.map(d =>
      d.id === debtor.id ? { ...d, status: 'quitado' as const } : d
    );
    setDebtors(updatedDebtors);

    addActivityLog({
      userId: currentUser.id,
      userName: currentUser.name,
      action: 'Marcar como Adimplente',
      module: 'inadimplentes',
      entityId: debtor.id,
      details: `Marcado como adimplente: ${debtor.name}`,
    });

    onBack();
  };

  const handleSaveNotes = () => {
    const debtors = getDebtors();
    const updatedNotes = notes + (newNote ? `\n\n[${new Date().toLocaleString()}] ${currentUser.name}:\n${newNote}` : '');
    const updatedDebtors = debtors.map(d =>
      d.id === debtor.id ? { ...d, notes: updatedNotes, updatedAt: new Date().toISOString() } : d
    );
    setDebtors(updatedDebtors);
    setNotes(updatedNotes);
    setNewNote('');

    addActivityLog({
      userId: currentUser.id,
      userName: currentUser.name,
      action: 'Adicionar Nota',
      module: 'inadimplentes',
      entityId: debtor.id,
      details: `Nota adicionada para: ${debtor.name}`,
    });
  };

  // Parse notes into individual sticky notes
  const parseNotes = (notesText: string) => {
    if (!notesText) return [];

    const noteRegex = /\[([^\]]+)\]\s+([^:]+):\n([\s\S]*?)(?=\n\n\[|$)/g;
    const parsedNotes: { date: string; author: string; content: string; }[] = [];
    let match;

    while ((match = noteRegex.exec(notesText)) !== null) {
      parsedNotes.push({
        date: match[1],
        author: match[2],
        content: match[3].trim(),
      });
    }

    return parsedNotes; // Already in most recent first order (reverse was removed)
  };

  const stickyNotes = parseNotes(notes);

  // Get user role by author name for color coding
  const getUserRoleByName = (authorName: string): string => {
    const users = getUsers();
    const user = users.find(u => u.name === authorName);
    return user?.role || 'operador';
  };

  // Color palette for sticky notes based on role
  const getRoleColor = (authorName: string) => {
    const role = getUserRoleByName(authorName);
    const roleColors = {
      admin: { bg: '#FFFFFF', text: '#000000', border: '#3B82F6' }, // Blue - Admin
      gerente: { bg: '#FFFFFF', text: '#000000', border: '#A855F7' }, // Purple - Gerente
      operador: { bg: '#FFFFFF', text: '#000000', border: '#EC4899' }, // Pink - Operador
      financeiro: { bg: '#FFFFFF', text: '#000000', border: '#8B5CF6' }, // Violet - Financeiro
    };
    return roleColors[role as keyof typeof roleColors] || roleColors.operador;
  };

  // Filter notes based on search and reverse to show most recent first
  const filteredNotes = stickyNotes.filter(note => {
    if (!searchNotes.trim()) return true;
    const searchLower = searchNotes.toLowerCase();
    return (
      note.content.toLowerCase().includes(searchLower) ||
      note.author.toLowerCase().includes(searchLower) ||
      note.date.toLowerCase().includes(searchLower)
    );
  }).reverse();

  // Split notes into active (first 6) and history (rest)
  const activeNotes = activeTab === 'active' ? filteredNotes.slice(0, visibleNotesCount) : [];
  const historyNotes = activeTab === 'history' ? filteredNotes : [];
  const displayNotes = activeTab === 'active' ? activeNotes : historyNotes;
  const hasMoreNotes = activeTab === 'active' && filteredNotes.length > visibleNotesCount;

  const toggleNegotiation = (negotiationId: string) => {
    if (expandedNegotiations.includes(negotiationId)) {
      setExpandedNegotiations(expandedNegotiations.filter(id => id !== negotiationId));
    } else {
      setExpandedNegotiations([...expandedNegotiations, negotiationId]);
    }
  };

  const getInstallmentStatusBadge = (status: InstallmentStatus) => {
    const colors = {
      pendente: 'bg-yellow-100 text-yellow-800',
      pago: 'bg-green-100 text-green-800',
      atrasado: 'bg-red-100 text-red-800',
      cancelado: 'bg-gray-100 text-gray-800',
    };
    const labels = {
      pendente: 'Pendente',
      pago: 'Pago',
      atrasado: 'Atrasado',
      cancelado: 'Cancelado',
    };
    return <span className={`px-2 py-1 rounded-full text-xs ${colors[status]}`}>{labels[status]}</span>;
  };

  const getNegotiationStatusLabel = (status: string) => {
    const labels = {
      rascunho: 'Rascunho',
      em_negociacao: 'Em Negociação',
      acordado: 'Parcialmente Pago',
      falhado: 'Falhado',
      concluido: 'Negociado',
    };
    const label = labels[status as keyof typeof labels];
    if (label) return label;
    // Capitalize first letter if no label found
    return status.charAt(0).toUpperCase() + status.slice(1);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setUploadedFile(file);

      // Create preview
      if (file.type.startsWith('image/')) {
        const reader = new FileReader();
        reader.onloadend = () => {
          setFilePreview(reader.result as string);
        };
        reader.readAsDataURL(file);
      } else {
        setFilePreview('');
      }
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();

    const file = e.dataTransfer.files?.[0];
    if (file && (file.type.startsWith('image/') || file.type === 'application/pdf')) {
      setUploadedFile(file);

      // Create preview
      if (file.type.startsWith('image/')) {
        const reader = new FileReader();
        reader.onloadend = () => {
          setFilePreview(reader.result as string);
        };
        reader.readAsDataURL(file);
      } else {
        setFilePreview('');
      }
    }
  };

  const handlePaste = (e: ClipboardEvent) => {
    if (!showReceiptModal) return;

    const items = e.clipboardData?.items;
    if (!items) return;

    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith('image/')) {
        const file = items[i].getAsFile();
        if (file) {
          setUploadedFile(file);

          const reader = new FileReader();
          reader.onloadend = () => {
            setFilePreview(reader.result as string);
          };
          reader.readAsDataURL(file);
          break;
        }
      }
    }
  };

  // Add paste event listener
  useEffect(() => {
    if (showReceiptModal) {
      window.addEventListener('paste', handlePaste);
      return () => {
        window.removeEventListener('paste', handlePaste);
      };
    }
  }, [showReceiptModal]);

  const handleUploadReceipt = async () => {
    if (!uploadedFile || !selectedInstallment || !selectedNegotiationId) return;

    // Open confirmation modal instead of uploading directly
    setShowConfirmReceiptModal(true);
  };

  const confirmUploadReceipt = async () => {
    if (!uploadedFile || !selectedInstallment || !selectedNegotiationId) return;

    // Convert file to base64
    const reader = new FileReader();
    reader.onloadend = () => {
      const base64String = reader.result as string;

      // Create receipt object
      const receipt: Receipt = {
        id: `receipt-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        negotiationId: selectedNegotiationId,
        debtorId: debtor.id,
        fileName: uploadedFile.name,
        fileType: uploadedFile.type,
        fileSize: uploadedFile.size,
        fileData: base64String,
        uploadedBy: currentUser.name,
        uploadedAt: new Date().toISOString(),
        metadata: {
          installmentId: selectedInstallment.id,
          amount: selectedInstallment.valor,
          date: selectedInstallment.dueDate || new Date().toISOString().split('T')[0],
        },
      };

      // Save receipt to localStorage
      const receipts = getReceipts();
      setReceipts([...receipts, receipt]);

      // Update negotiation with receiptId
      const negotiations = getNegotiations();
      const updatedNegotiations = negotiations.map(n => {
        if (n.id === selectedNegotiationId) {
          return {
            ...n,
            negotiationInstallments: n.negotiationInstallments?.map((i: any) => {
              if (i.id === selectedInstallment.id) {
                return {
                  ...i,
                  receiptId: receipt.id,
                };
              }
              return i;
            }) || [],
          };
        }
        return n;
      });
      setNegotiations(updatedNegotiations);

      // Close modals and reset state
      setShowConfirmReceiptModal(false);
      setShowReceiptModal(false);
      setUploadedFile(null);
      setFilePreview('');
      setSelectedInstallment(null);
      setSelectedNegotiationId('');

      // Add activity log
      addActivityLog({
        userId: currentUser.id,
        userName: currentUser.name,
        action: 'Upload de Comprovante',
        module: 'comprovantes',
        entityId: debtor.id,
        details: `Comprovante anexado para ${debtor.name} - Parcela ${selectedInstallment.numero}`,
      });

      // Force component update without page reload
      setForceUpdate(prev => prev + 1);
    };

    reader.readAsDataURL(uploadedFile);
  };

  const handleViewReceipt = (receiptId: string) => {
    const receipts = getReceipts();
    const receipt = receipts.find(r => r.id === receiptId);
    if (receipt) {
      setViewingReceipt(receipt);
      setShowViewReceiptModal(true);
    }
  };

  const handleManualApproval = () => {
    if (!installmentForApproval || !negotiationIdForApproval) return;

    const allNegotiations = getNegotiations();
    const negotiationIndex = allNegotiations.findIndex(n => n.id === negotiationIdForApproval);

    if (negotiationIndex === -1) return;

    const negotiation = allNegotiations[negotiationIndex];
    const installmentIndex = negotiation.negotiationInstallments?.findIndex(
      (inst: any) => inst.id === installmentForApproval.id
    );

    if (installmentIndex === undefined || installmentIndex === -1) return;

    // Update installment status
    if (negotiation.negotiationInstallments) {
      negotiation.negotiationInstallments[installmentIndex] = {
        ...negotiation.negotiationInstallments[installmentIndex],
        status: 'pago',
        paidAt: new Date().toISOString(),
        paymentMethod: 'Aprovação Manual',
      };

      // Recalculate amounts
      const amountRecovered = negotiation.negotiationInstallments
        .filter((inst: any) => inst.status === 'pago')
        .reduce((sum: number, inst: any) => sum + inst.valor, 0);

      const remainingBalance = negotiation.proposedAmount - amountRecovered;

      // Update negotiation status if all installments are paid
      const allPaid = negotiation.negotiationInstallments.every((inst: any) => inst.status === 'pago');
      if (allPaid) {
        negotiation.status = 'concluido';
      }

      negotiation.amountRecovered = Math.round(amountRecovered * 100) / 100;
      negotiation.remainingBalance = Math.round(remainingBalance * 100) / 100;
      negotiation.updatedAt = new Date().toISOString();

      allNegotiations[negotiationIndex] = negotiation;
      setNegotiations(allNegotiations);

      // Update debtor if negotiation is completed
      if (allPaid) {
        const allDebtors = getDebtors();
        const debtorIndex = allDebtors.findIndex(d => d.id === debtor.id);
        if (debtorIndex !== -1) {
          allDebtors[debtorIndex].status = 'quitado';
          setDebtors(allDebtors);
        }
      }

      // Add activity log
      addActivityLog({
        userId: currentUser.id,
        userName: currentUser.name,
        action: 'Aprovação Manual',
        module: 'negociacoes',
        entityId: debtor.id,
        details: `Parcela ${installmentForApproval.numero} aprovada manualmente para ${debtor.name}`,
      });

      setShowManualApprovalModal(false);
      setInstallmentForApproval(null);
      setNegotiationIdForApproval('');
      setForceUpdate(prev => prev + 1);
    }
  };

  return (
    <div className="p-4 md:p-6 lg:p-8 bg-gray-50 min-h-screen">
      {/* Header */}
      <div className="mb-6">
        <div className="flex items-center justify-between gap-4 mb-6">
          <div className="flex items-center gap-3">
            <button
              onClick={onBack}
              className="p-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
              title="Voltar"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h1 className="text-gray-900 text-[20px] md:text-[24px] font-semibold truncate">{debtor.name}</h1>
          </div>

          <div className="flex flex-wrap items-center gap-2 md:gap-3 justify-end">
            <span className={`px-3 py-1 rounded-full text-xs md:text-sm ${getStatusColor(debtor.status)}`}>
              Status: {getStatusLabel(debtor.status)}
            </span>
            {canMarkAsPaid && currentUser.role !== 'operador' && (
              <Button
                variant="outline"
                icon={CheckCircle}
                onClick={handleMarkAsPaid}
                className="border-green-600 text-green-600 hover:bg-green-50 flex-1 sm:flex-initial"
              >
                <span className="hidden sm:inline">Marcar como Adimplente</span>
                <span className="sm:hidden">Adimplente</span>
              </Button>
            )}
            <Button
              variant="outline"
              icon={FileText}
              onClick={() => setShowNotesModal(true)}
              className="flex-1 sm:flex-initial"
            >
              Notas
            </Button>
            {canEditInModule(currentUser.role, 'debtors') && (
              <Button
                variant="outline"
                icon={Edit2}
                onClick={() => onEdit(debtor)}
                className="flex-1 sm:flex-initial"
              >
                Editar
              </Button>
            )}
            <Button
              variant="primary"
              icon={Plus}
              onClick={() => onCreateNegotiation?.(debtor)}
              className="flex-1 sm:flex-initial w-full sm:w-auto"
            >
              <span className="hidden sm:inline">Registrar Negociação</span>
              <span className="sm:hidden">Nova Negociação</span>
            </Button>
          </div>
        </div>
      </div>

      {/* Cards de Destaque */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6 mb-6">
        <div className="bg-white rounded-lg shadow p-6">
          <p className="text-gray-600 text-sm mb-2">Valor Original</p>
          <p className="text-gray-900 text-2xl">{formatCurrency(installmentStats.totalOriginal)}</p>
        </div>
        <div className="bg-white rounded-lg shadow p-6 border-l-4 border-red-500">
          <p className="text-gray-600 text-sm mb-2">Dívida Atual</p>
          <p className="text-red-600 text-2xl">{formatCurrency(currentDebt)}</p>
          <p className="text-gray-500 text-xs mt-1">Incluindo juros e multas</p>
        </div>
        <div className="bg-white rounded-lg shadow p-6 border-l-4 border-green-500">
          <p className="text-gray-600 text-sm mb-2">Negociação Disponível</p>
          <p className="text-green-600 text-2xl">{formatCurrency(minNegotiationValue)}</p>
          <p className="text-gray-500 text-xs mt-1">Menor valor disponível</p>
        </div>
      </div>

      {/* Dados Pessoais */}
      <div className="bg-white rounded-lg shadow p-4 md:p-6 mb-6">
        <h2 className="text-gray-900 mb-4 text-[18px] md:text-[20px] font-semibold">Dados Pessoais</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6">
          <div>
            <p className="text-gray-500 text-sm">Nome Completo</p>
            <p className="text-gray-900">{debtor.name}</p>
          </div>
          <div>
            <p className="text-gray-500 text-sm">Email</p>
            <p className="text-gray-900 break-all">{debtor.email}</p>
          </div>
          <div>
            <p className="text-gray-500 text-sm">Telefone</p>
            <p className="text-gray-900">{formatPhone(debtor.phone)}</p>
          </div>
          <div>
            <p className="text-gray-500 text-sm">CPF/CNPJ</p>
            <p className="text-gray-900">{formatCPFCNPJ(debtor.cpfCnpj)}</p>
          </div>
          <div>
            <p className="text-gray-500 text-sm">Profissão</p>
            <p className="text-gray-900">{debtor.profession || '-'}</p>
          </div>
          <div className="sm:col-span-2">
            <p className="text-gray-500 text-sm">Endereço Completo</p>
            <p className="text-gray-900">
              {debtor.address}, {debtor.city} - {debtor.state}, {debtor.zipCode}
            </p>
          </div>
          <div>
            <p className="text-gray-500 text-sm">País</p>
            <p className="text-gray-900">{debtor.country || '-'}</p>
          </div>
        </div>
      </div>

      {/* Dados de Inadimplência */}
      <div className="bg-white rounded-lg shadow mb-6">
        <button
          onClick={() => setShowDebtSection(!showDebtSection)}
          className="w-full p-4 md:p-6 flex items-center justify-between hover:bg-gray-50 transition-colors"
        >
          <h2 className="text-gray-900 text-[18px] md:text-[20px] font-semibold">Dados de Inadimplência</h2>
          {showDebtSection ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
        </button>

        {showDebtSection && (
          <div className="px-4 md:px-6 pb-4 md:pb-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6">
              <div>
                <p className="text-gray-500 text-sm">Produto Adquirido</p>
                <p className="text-gray-900">{debtor.product || '-'}</p>
              </div>
              <div>
                <p className="text-gray-500 text-sm">Valor Original da Compra</p>
                <p className="text-gray-900">{formatCurrency(debtor.debtAmount)}</p>
              </div>
              <div>
                <p className="text-gray-500 text-sm">Data da Compra</p>
                <p className="text-gray-900">{formatDate(debtor.debtDate)}</p>
              </div>
              <div>
                <p className="text-gray-500 text-sm">Tempo de Inadimplência</p>
                <p className="text-gray-900">{getDaysOverdue(debtor.debtDate)} dias</p>
              </div>
              <div>
                <p className="text-gray-500 text-sm">Parcelas Pendentes</p>
                <p className="text-gray-900">{installmentStats.pendingCount + installmentStats.overdueCount}</p>
              </div>
              <div>
                <p className="text-gray-500 text-sm">Valor das Parcelas Pendentes</p>
                <p className="text-gray-900">{formatCurrency(installmentStats.totalPending + installmentStats.totalOverdue)}</p>
              </div>
              <div>
                <p className="text-gray-500 text-sm">Juros Acumulados</p>
                <p className="text-gray-900">{formatCurrency(installmentStats.totalFees)}</p>
              </div>
              <div>
                <p className="text-gray-500 text-sm">Total de Multas</p>
                <p className="text-gray-900">{formatCurrency(installmentStats.totalFines)}</p>
              </div>
              <div>
                <p className="text-gray-500 text-sm">Valor Total da Dívida Atualizado</p>
                <p className="text-red-600 text-xl">{formatCurrency(currentDebt)}</p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Histórico de Parcelas Originais */}
      {debtor.installments && debtor.installments.length > 0 && (
        <div className="bg-white rounded-lg shadow mb-6">
          <button
            onClick={() => setShowInstallmentsSection(!showInstallmentsSection)}
            className="w-full p-6 flex items-center justify-between hover:bg-gray-50"
          >
            <h2 className="text-gray-900">Histórico de Parcelas Originais</h2>
            {showInstallmentsSection ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
          </button>

          {showInstallmentsSection && (
            <div className="px-6 pb-6">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr>
                      <th className="px-4 py-3 text-left text-gray-700 text-xs uppercase">Status</th>
                      <th className="px-4 py-3 text-left text-gray-700 text-xs uppercase">Data Vencimento</th>
                      <th className="px-4 py-3 text-left text-gray-700 text-xs uppercase">Nº Parcela</th>
                      <th className="px-4 py-3 text-left text-gray-700 text-xs uppercase">Valor Base</th>
                      <th className="px-4 py-3 text-left text-gray-700 text-xs uppercase">Juros</th>
                      <th className="px-4 py-3 text-left text-gray-700 text-xs uppercase">Multa</th>
                      <th className="px-4 py-3 text-left text-gray-700 text-xs uppercase">Valor Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {debtor.installments.map(installment => (
                      <tr key={installment.id} className="hover:bg-gray-50">
                        <td className="px-4 py-3">{getInstallmentStatusBadge(installment.status)}</td>
                        <td className="px-4 py-3 text-gray-900">{installment.dueDate ? formatDate(installment.dueDate) : '-'}</td>
                        <td className="px-4 py-3 text-gray-900">{installment.numero}/{installment.total}</td>
                        <td className="px-4 py-3 text-gray-900">{formatCurrency(installment.valorBase)}</td>
                        <td className="px-4 py-3 text-gray-900">{formatCurrency(installment.juros)}</td>
                        <td className="px-4 py-3 text-gray-900">{formatCurrency(installment.multa)}</td>
                        <td className="px-4 py-3 text-gray-900">{formatCurrency(installment.valor)}</td>
                      </tr>
                    ))}
                    <tr className="bg-gray-50 font-semibold">
                      <td colSpan={3} className="px-4 py-3 text-gray-900">Total</td>
                      <td className="px-4 py-3 text-gray-900">{formatCurrency(installmentStats.totalOriginal)}</td>
                      <td className="px-4 py-3 text-gray-900">{formatCurrency(installmentStats.totalFees)}</td>
                      <td className="px-4 py-3 text-gray-900">{formatCurrency(installmentStats.totalFines)}</td>
                      <td className="px-4 py-3 text-gray-900">{formatCurrency(currentDebt)}</td>
                    </tr>
                    <tr className="bg-blue-50">
                      <td colSpan={6} className="px-4 py-3 text-gray-700">Valor Pago</td>
                      <td className="px-4 py-3 text-green-600">{formatCurrency(installmentStats.totalPaid)}</td>
                    </tr>
                    <tr className="bg-yellow-50">
                      <td colSpan={6} className="px-4 py-3 text-gray-700">Valor a Pagar</td>
                      <td className="px-4 py-3 text-yellow-600">{formatCurrency(installmentStats.totalPending)}</td>
                    </tr>
                    <tr className="bg-red-50">
                      <td colSpan={6} className="px-4 py-3 text-gray-700">Valor Vencido</td>
                      <td className="px-4 py-3 text-red-600">{formatCurrency(installmentStats.totalOverdue)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Negociações */}
      <div className="bg-white rounded-lg shadow">
        <div className="p-6 border-b flex items-center justify-between">
          <h2 className="text-gray-900">Negociações</h2>
          {negotiations.length > 0 && (
            <Button
              variant="primary"
              icon={Plus}
              onClick={() => onCreateNegotiation?.(debtor)}
            >
              Nova Negociação
            </Button>
          )}
        </div>

        {negotiations.length === 0 ? (
          <div className="p-8 text-center text-gray-500">
            <p>Nenhuma negociação registrada ainda.</p>
            <Button
              variant="primary"
              icon={Plus}
              onClick={() => onCreateNegotiation?.(debtor)}
              className="mt-4"
            >
              Iniciar Primeira Negociação
            </Button>
          </div>
        ) : (
          <div className="divide-y divide-gray-200">
            {negotiations.map(negotiation => (
              <div key={negotiation.id} className="border-b last:border-b-0">
                {/* Accordion Header */}
                <button
                  onClick={() => toggleNegotiation(negotiation.id)}
                  className="w-full p-6 hover:bg-gray-50 transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex-1 grid grid-cols-6 gap-4 text-left">
                      <div>
                        <p className="text-gray-500 text-xs mb-1">Status Atual</p>
                        <div className="flex flex-col gap-1">
                          <span className={`px-2 py-1 rounded-full text-xs inline-block w-fit ${negotiation.status === 'concluido' ? 'bg-green-100 text-green-800' :
                            negotiation.status === 'acordado' ? 'bg-blue-100 text-blue-800' :
                              negotiation.status === 'em_negociacao' ? 'bg-yellow-100 text-yellow-800' :
                                'bg-red-100 text-red-800'
                            }`}>
                            {getNegotiationStatusLabel(negotiation.status)}
                          </span>
                          {negotiation.createdByName && (
                            <span className="px-2 py-1 rounded-full text-xs inline-block w-fit bg-purple-100 text-purple-800">
                              {negotiation.createdByName}
                            </span>
                          )}
                        </div>
                      </div>
                      <div>
                        <p className="text-gray-500 text-xs mb-1">Data da Negociação</p>
                        <p className="text-gray-900">{formatDate(negotiation.createdAt)}</p>
                      </div>
                      <div>
                        <p className="text-gray-500 text-xs mb-1">Desconto</p>
                        <p className="text-gray-900">
                          {negotiation.discountPercent
                            ? `${negotiation.discountPercent.toFixed(1)}%`
                            : negotiation.discountAmount
                              ? formatCurrency(negotiation.discountAmount)
                              : '-'}
                        </p>
                      </div>
                      <div>
                        <p className="text-gray-500 text-xs mb-1">Valor Original da Dívida</p>
                        <p className="text-gray-900">{formatCurrency(negotiation.originalAmount)}</p>
                      </div>
                      <div>
                        <p className="text-gray-500 text-xs mb-1">Valor Já Recuperado</p>
                        <p className="text-green-600">{formatCurrency(negotiation.amountRecovered || 0)}</p>
                      </div>
                      <div>
                        <p className="text-gray-500 text-xs mb-1">Saldo Remanescente</p>
                        <p className="text-red-600">{formatCurrency(negotiation.remainingBalance || negotiation.proposedAmount)}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 ml-4">
                      <div
                        onClick={(e) => {
                          e.stopPropagation();
                          onShowPaymentLinks?.(debtor);
                        }}
                        className="inline-flex items-center gap-2 px-4 py-2 text-gray-700 hover:bg-gray-100 rounded-md transition-colors text-sm cursor-pointer"
                      >
                        <LinkIcon className="w-5 h-5" />
                        Links
                      </div>
                      {expandedNegotiations.includes(negotiation.id) ?
                        <ChevronUp className="w-5 h-5 text-gray-400" /> :
                        <ChevronDown className="w-5 h-5 text-gray-400" />
                      }
                    </div>
                  </div>
                </button>

                {/* Accordion Body */}
                {expandedNegotiations.includes(negotiation.id) && (
                  <div className="pb-6">
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead className="bg-gray-50 border-b border-gray-200">
                          <tr>
                            <th className="px-4 py-3 text-left text-gray-700 text-xs uppercase">Status</th>
                            <th className="px-4 py-3 text-left text-gray-700 text-xs uppercase">Data Vencimento</th>
                            <th className="px-4 py-3 text-left text-gray-700 text-xs uppercase">Nº Parcela</th>
                            <th className="px-4 py-3 text-left text-gray-700 text-xs uppercase">Forma de Pagamento</th>
                            <th className="px-4 py-3 text-left text-gray-700 text-xs uppercase">Valor Base</th>
                            <th className="px-4 py-3 text-left text-gray-700 text-xs uppercase">Juros</th>
                            <th className="px-4 py-3 text-left text-gray-700 text-xs uppercase">Multa</th>
                            <th className="px-4 py-3 text-left text-gray-700 text-xs uppercase">Valor Total</th>
                            <th className="px-4 py-3 text-center text-gray-700 text-xs uppercase">Comprovante</th>
                            <th className="px-4 py-3 text-center text-gray-700 text-xs uppercase">Aprovação Manual</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-200">
                          {negotiation.negotiationInstallments && negotiation.negotiationInstallments.length > 0 ? (
                            negotiation.negotiationInstallments.map((installment: any) => (
                              <tr key={installment.id} className="hover:bg-gray-50">
                                <td className="px-4 py-3">{getInstallmentStatusBadge(installment.status)}</td>
                                <td className="px-4 py-3 text-gray-900">{installment.dueDate ? formatDate(installment.dueDate) : '-'}</td>
                                <td className="px-4 py-3 text-gray-900">{installment.numero}</td>
                                <td className="px-4 py-3 text-gray-900">{installment.paymentMethod || '-'}</td>
                                <td className="px-4 py-3 text-gray-900">{formatCurrency(installment.valorBase)}</td>
                                <td className="px-4 py-3 text-gray-900">{formatCurrency(installment.juros)}</td>
                                <td className="px-4 py-3 text-gray-900">{formatCurrency(installment.multa)}</td>
                                <td className="px-4 py-3 text-gray-900">{formatCurrency(installment.valor)}</td>
                                <td className="px-4 py-3 text-center">
                                  {installment.receiptId ? (
                                    <button className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg" title="Ver Comprovante" onClick={() => handleViewReceipt(installment.receiptId)}>
                                      <Eye className="w-4 h-4" />
                                    </button>
                                  ) : (
                                    <button className="p-2 text-gray-600 hover:bg-gray-100 rounded-lg" title="Upload de Comprovante" onClick={() => {
                                      setSelectedInstallment(installment);
                                      setSelectedNegotiationId(negotiation.id);
                                      setShowReceiptModal(true);
                                    }}>
                                      <Upload className="w-4 h-4" />
                                    </button>
                                  )}
                                </td>
                                <td className="px-4 py-3 text-center">
                                  {installment.status === 'pago' ? (
                                    <span className="text-green-600 text-xs">
                                      ✓ Aprovado
                                    </span>
                                  ) : (
                                    <button
                                      className="p-2 text-green-600 hover:bg-green-50 rounded-lg"
                                      title="Aprovar Manualmente"
                                      onClick={() => {
                                        setInstallmentForApproval(installment);
                                        setNegotiationIdForApproval(negotiation.id);
                                        setShowManualApprovalModal(true);
                                      }}
                                    >
                                      <CheckCircle className="w-4 h-4" />
                                    </button>
                                  )}
                                </td>
                              </tr>
                            ))
                          ) : (
                            <tr key="no-installments">
                              <td colSpan={10} className="px-4 py-6 text-center text-gray-500">
                                Nenhuma parcela registrada nesta negociação
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Notes Modal */}
      {showNotesModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-4xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-gray-900">Notas do Aluno</h2>
                <button
                  onClick={() => {
                    setShowNotesModal(false);
                    setNewNote('');
                    setExpandedNoteIndex(null);
                    setSearchNotes('');
                    setActiveTab('active');
                    setVisibleNotesCount(6);
                  }}
                  className="p-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                  title="Fechar"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Tabs */}
              <div className="flex gap-2 mb-4 border-b border-gray-200">
                <button
                  onClick={() => {
                    setActiveTab('active');
                    setExpandedNoteIndex(null);
                  }}
                  className={`px-4 py-2 text-sm transition-colors ${activeTab === 'active'
                    ? 'text-[#0066ff] border-b-2 border-[#0066ff] font-semibold'
                    : 'text-gray-600 hover:text-gray-900'
                    }`}
                >
                  Nova Nota
                </button>
                <button
                  onClick={() => {
                    setActiveTab('history');
                    setExpandedNoteIndex(null);
                    setVisibleNotesCount(6);
                  }}
                  className={`px-4 py-2 text-sm transition-colors ${activeTab === 'history'
                    ? 'text-[#0066ff] border-b-2 border-[#0066ff] font-semibold'
                    : 'text-gray-600 hover:text-gray-900'
                    }`}
                >
                  Histórico de Notas ({stickyNotes.length})
                </button>
              </div>

              {/* Tab Content: Nova Nota */}
              {activeTab === 'active' && (
                <div className="pt-4">
                  <div className="flex items-center justify-between mb-2">
                    <label className="block text-gray-700 text-sm">Escreva sua observação</label>
                    <span className="text-xs text-gray-500">
                      {newNote.length}/500 caracteres
                    </span>
                  </div>
                  <textarea
                    value={newNote}
                    onChange={(e) => {
                      if (e.target.value.length <= 500) {
                        setNewNote(e.target.value);
                      }
                    }}
                    maxLength={500}
                    className="w-full px-4 py-3 border-2 border-gray-300 rounded-md bg-white text-gray-900 min-h-[300px] focus:outline-none focus:border-[#0066ff] transition-colors"
                    placeholder="Digite sua observação (máximo 500 caracteres)..."
                  />

                  <div className="flex gap-3 justify-end mt-4 pt-4 border-t">
                    <Button
                      variant="outline"
                      icon={X}
                      onClick={() => {
                        setShowNotesModal(false);
                        setNewNote('');
                        setExpandedNoteIndex(null);
                        setSearchNotes('');
                        setActiveTab('active');
                        setVisibleNotesCount(6);
                      }}
                    >
                      Cancelar
                    </Button>
                    <Button
                      variant="primary"
                      icon={Plus}
                      onClick={handleSaveNotes}
                      disabled={!newNote.trim()}
                    >
                      Adicionar Nota
                    </Button>
                  </div>
                </div>
              )}

              {/* Tab Content: Histórico de Notas */}
              {activeTab === 'history' && (
                <div className="pt-4">
                  {/* Search Bar */}
                  {stickyNotes.length > 0 && (
                    <div className="mb-4 flex gap-2">
                      <div className="flex-1 relative">
                        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                        <input
                          type="text"
                          value={searchNotes}
                          onChange={(e) => setSearchNotes(e.target.value)}
                          placeholder="Buscar notas por texto, autor ou data..."
                          className="w-full pl-10 pr-4 py-2 border-2 border-gray-300 rounded-md bg-white text-gray-900 focus:outline-none focus:border-[#0066ff] transition-colors"
                        />
                      </div>
                      {searchNotes && (
                        <button
                          onClick={() => setSearchNotes('')}
                          className="px-4 py-2 border border-gray-300 text-gray-700 rounded-md hover:bg-gray-50 transition-colors"
                        >
                          Limpar
                        </button>
                      )}
                    </div>
                  )}

                  {/* Sticky Notes Grid */}
                  {filteredNotes.slice(0, visibleNotesCount).length > 0 && (
                    <div className="mb-6 space-y-2">
                      {filteredNotes.slice(0, visibleNotesCount).map((note, index) => {
                        const color = getRoleColor(note.author);
                        const isExpanded = expandedNoteIndex === index;

                        return (
                          <div
                            key={index}
                            onClick={() => setExpandedNoteIndex(isExpanded ? null : index)}
                            className="cursor-pointer transition-all duration-200 hover:shadow-lg group relative"
                            style={{
                              backgroundColor: color.bg,
                              borderLeft: `4px solid ${color.border}`,
                              boxShadow: isExpanded
                                ? '0 8px 16px rgba(0,0,0,0.12), 0 2px 4px rgba(0,0,0,0.08)'
                                : '0 2px 8px rgba(0,0,0,0.08)',
                              transform: isExpanded ? 'translateY(-2px)' : 'translateY(0)',
                            }}
                          >
                            <div className="p-2.5 rounded-r-lg">
                              {/* Collapsed View */}
                              {!isExpanded && (
                                <div>
                                  <div className="flex items-start justify-between gap-3 mb-0.5">
                                    <p
                                      className="text-sm font-semibold"
                                      style={{ color: '#1F2937' }}
                                    >
                                      {note.author}
                                    </p>
                                    <div className="flex items-center gap-2">
                                      <p
                                        className="text-xs"
                                        style={{ color: '#6B7280' }}
                                      >
                                        {note.date}
                                      </p>
                                      <ChevronDown className="w-4 h-4 text-gray-400 group-hover:text-gray-600 transition-colors" />
                                    </div>
                                  </div>
                                  <p
                                    className="text-sm line-clamp-2"
                                    style={{ color: '#4B5563' }}
                                  >
                                    {note.content}
                                  </p>
                                </div>
                              )}

                              {/* Expanded View */}
                              {isExpanded && (
                                <div>
                                  <div className="flex items-start justify-between gap-3 mb-2">
                                    <p
                                      className="font-semibold"
                                      style={{ color: '#1F2937' }}
                                    >
                                      {note.author}
                                    </p>
                                    <div className="flex items-center gap-2">
                                      <p
                                        className="text-xs"
                                        style={{ color: '#6B7280' }}
                                      >
                                        {note.date}
                                      </p>
                                      <ChevronUp className="w-4 h-4 text-gray-600" />
                                    </div>
                                  </div>
                                  <div
                                    className="px-2.5 py-1.5 bg-white/50 rounded-lg"
                                  >
                                    <p
                                      className="text-sm whitespace-pre-wrap leading-relaxed"
                                      style={{ color: '#374151' }}
                                    >
                                      {note.content}
                                    </p>
                                  </div>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Ver Mais Button */}
                  {filteredNotes.length > visibleNotesCount && (
                    <div className="text-center mb-6">
                      <button
                        onClick={() => setVisibleNotesCount(prev => prev + 6)}
                        className="px-6 py-2 border-2 border-[#0066ff] text-[#0066ff] rounded-md hover:bg-blue-50 transition-colors"
                      >
                        Ver Mais ({filteredNotes.length - visibleNotesCount} notas restantes)
                      </button>
                    </div>
                  )}

                  {stickyNotes.length === 0 && (
                    <div className="text-center py-8 text-gray-500">
                      <FileText className="w-12 h-12 mx-auto mb-3 opacity-50" />
                      <p>Nenhuma nota adicionada ainda</p>
                    </div>
                  )}

                  {filteredNotes.length === 0 && stickyNotes.length > 0 && (
                    <div className="text-center py-8 text-gray-500">
                      <Search className="w-12 h-12 mx-auto mb-3 opacity-50" />
                      <p>Nenhuma nota encontrada com os critérios de busca</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Receipt Upload Modal */}
      {showReceiptModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-3xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-gray-900">Upload de Comprovante de Pagamento</h2>
                <button
                  onClick={() => {
                    setShowReceiptModal(false);
                    setUploadedFile(null);
                    setFilePreview('');
                    setSelectedInstallment(null);
                    setSelectedNegotiationId('');
                  }}
                  className="p-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                  title="Fechar"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Installment Info */}
              {selectedInstallment && (
                <div className="bg-blue-50 rounded-lg p-4 mb-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-gray-700 text-sm">Parcela nº {selectedInstallment.numero}</p>
                      <p className="text-gray-900 text-lg">{formatCurrency(selectedInstallment.valor)}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-gray-700 text-sm">Vencimento</p>
                      <p className="text-gray-900">{selectedInstallment.dueDate ? formatDate(selectedInstallment.dueDate) : '-'}</p>
                    </div>
                  </div>
                </div>
              )}

              {!uploadedFile ? (
                <>
                  {/* Drag and Drop Area */}
                  <div
                    className="border-2 border-dashed border-gray-300 rounded-lg p-12 text-center hover:border-[#0066ff] hover:bg-blue-50 transition-all cursor-pointer mb-4"
                    onDragOver={handleDragOver}
                    onDrop={handleDrop}
                    onClick={() => document.getElementById('file-input-receipt')?.click()}
                  >
                    <Upload className="w-16 h-16 text-gray-400 mx-auto mb-4" />
                    <p className="text-gray-900 mb-2">Arraste e solte o comprovante aqui</p>
                    <p className="text-gray-500 text-sm mb-4">ou clique para selecionar o arquivo</p>
                    <div className="flex items-center justify-center gap-4 text-xs text-gray-500">
                      <div className="flex items-center gap-1">
                        <div className="px-2 py-1 bg-gray-100 rounded border border-gray-300">
                          <Upload className="w-3 h-3" />
                        </div>
                        <span>Clique</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <div className="px-2 py-1 bg-gray-100 rounded border border-gray-300">
                          Ctrl+V
                        </div>
                        <span>Cole da área de transferência</span>
                      </div>
                    </div>
                  </div>

                  {/* Hidden File Input */}
                  <input
                    id="file-input-receipt"
                    type="file"
                    accept="image/*,application/pdf"
                    onChange={handleFileChange}
                    className="hidden"
                  />

                  <p className="text-center text-gray-500 text-xs">
                    Formatos aceitos: Imagens (JPG, PNG, GIF, WebP) e PDF • Tamanho máximo: 10MB
                  </p>
                </>
              ) : (
                <>
                  {/* File Preview */}
                  <div className="mb-6">
                    <div className="flex items-center justify-between mb-3">
                      <p className="text-gray-700">Arquivo selecionado</p>
                      <button
                        onClick={() => {
                          setUploadedFile(null);
                          setFilePreview('');
                        }}
                        className="text-sm text-red-600 hover:text-red-700 flex items-center gap-1"
                      >
                        <X className="w-4 h-4" />
                        Remover
                      </button>
                    </div>

                    {filePreview ? (
                      <div className="w-full bg-gray-100 rounded-lg overflow-hidden border border-gray-200">
                        <img
                          src={filePreview}
                          alt="Preview"
                          className="w-full h-auto max-h-96 object-contain"
                        />
                      </div>
                    ) : (
                      <div className="w-full bg-gray-100 rounded-lg p-8 text-center border border-gray-200">
                        <FileText className="w-16 h-16 text-gray-400 mx-auto mb-3" />
                        <p className="text-gray-700">{uploadedFile.name}</p>
                        <p className="text-gray-500 text-sm">{(uploadedFile.size / 1024).toFixed(2)} KB</p>
                      </div>
                    )}
                  </div>
                </>
              )}

              <div className="flex gap-3 justify-end pt-4 border-t">
                <Button
                  variant="outline"
                  icon={X}
                  onClick={() => {
                    setShowReceiptModal(false);
                    setUploadedFile(null);
                    setFilePreview('');
                    setSelectedInstallment(null);
                    setSelectedNegotiationId('');
                  }}
                >
                  Cancelar
                </Button>
                <Button
                  variant="primary"
                  icon={Upload}
                  onClick={handleUploadReceipt}
                  disabled={!uploadedFile || !selectedInstallment || !selectedNegotiationId}
                >
                  Revisar e Enviar
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Receipt Modal */}
      {showConfirmReceiptModal && selectedInstallment && uploadedFile && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-[60]">
          <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-gray-900">Confirmar Envio de Comprovante</h2>
                <button
                  onClick={() => setShowConfirmReceiptModal(false)}
                  className="p-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                  title="Fechar"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Installment Info */}
              <div className="bg-blue-50 rounded-lg p-4 mb-6">
                <h3 className="text-gray-700 mb-3">Informações da Parcela</h3>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-gray-600 text-sm">Número da Parcela</p>
                    <p className="text-gray-900">Parcela nº {selectedInstallment.numero}</p>
                  </div>
                  <div>
                    <p className="text-gray-600 text-sm">Valor</p>
                    <p className="text-gray-900">{formatCurrency(selectedInstallment.valor)}</p>
                  </div>
                  <div>
                    <p className="text-gray-600 text-sm">Vencimento</p>
                    <p className="text-gray-900">{selectedInstallment.dueDate ? formatDate(selectedInstallment.dueDate) : '-'}</p>
                  </div>
                  <div>
                    <p className="text-gray-600 text-sm">Forma de Pagamento</p>
                    <p className="text-gray-900">{selectedInstallment.paymentMethod || '-'}</p>
                  </div>
                </div>
              </div>

              {/* File Preview */}
              <div className="mb-6">
                <h3 className="text-gray-700 mb-3">Comprovante que será enviado</h3>
                <div className="bg-gray-50 rounded-lg p-4 mb-3">
                  <div className="flex items-center gap-3 mb-2">
                    <FileText className="w-5 h-5 text-gray-500" />
                    <div>
                      <p className="text-gray-900">{uploadedFile.name}</p>
                      <p className="text-gray-500 text-sm">{(uploadedFile.size / 1024).toFixed(2)} KB</p>
                    </div>
                  </div>
                </div>

                {filePreview && (
                  <div className="w-full bg-gray-100 rounded-lg overflow-hidden border border-gray-200">
                    <img
                      src={filePreview}
                      alt="Preview do comprovante"
                      className="w-full h-auto max-h-80 object-contain"
                    />
                  </div>
                )}
              </div>

              <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mb-6">
                <p className="text-yellow-800 text-sm">
                  ⚠️ Por favor, verifique se o comprovante está correto antes de confirmar o envio.
                </p>
              </div>

              <div className="flex gap-3 justify-end pt-4 border-t">
                <Button
                  variant="outline"
                  icon={X}
                  onClick={() => setShowConfirmReceiptModal(false)}
                >
                  Cancelar
                </Button>
                <Button
                  variant="primary"
                  icon={CheckCircle}
                  onClick={confirmUploadReceipt}
                >
                  Confirmar Envio
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* View Receipt Modal */}
      {showViewReceiptModal && viewingReceipt && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-4xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-gray-900">Comprovante de Pagamento</h2>
                <button
                  onClick={() => {
                    setShowViewReceiptModal(false);
                    setViewingReceipt(null);
                  }}
                  className="p-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                  title="Fechar"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* File Info */}
              <div className="bg-gray-50 rounded-lg p-4 mb-4">
                <div className="grid grid-cols-3 gap-4 text-sm">
                  <div>
                    <p className="text-gray-500">Nome do Arquivo</p>
                    <p className="text-gray-900">{viewingReceipt.fileName}</p>
                  </div>
                  <div>
                    <p className="text-gray-500">Enviado por</p>
                    <p className="text-gray-900">{viewingReceipt.uploadedBy}</p>
                  </div>
                  <div>
                    <p className="text-gray-500">Data do Upload</p>
                    <p className="text-gray-900">{formatDate(viewingReceipt.uploadedAt)}</p>
                  </div>
                </div>
              </div>

              {/* File Preview */}
              {viewingReceipt.fileData && (
                <div className="mb-4">
                  <p className="text-gray-700 text-sm mb-2">Comprovante</p>
                  <div className="w-full bg-gray-100 rounded-lg overflow-hidden flex items-center justify-center" style={{ minHeight: '500px' }}>
                    {viewingReceipt.fileType.startsWith('image/') ? (
                      <img
                        src={viewingReceipt.fileData}
                        alt="Comprovante"
                        className="max-w-full max-h-[500px] object-contain"
                      />
                    ) : (
                      <div className="text-center p-8">
                        <FileText className="w-16 h-16 text-gray-400 mx-auto mb-4" />
                        <p className="text-gray-600 mb-4">Arquivo PDF</p>
                        <a
                          href={viewingReceipt.fileData}
                          download={viewingReceipt.fileName}
                          className="inline-flex items-center gap-2 px-4 py-2 bg-[#0066ff] text-white rounded-md hover:bg-[#0052cc] transition-colors"
                        >
                          <Download className="w-4 h-4" />
                          Baixar PDF
                        </a>
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div className="flex gap-3 justify-end">
                <a
                  href={viewingReceipt.fileData}
                  download={viewingReceipt.fileName}
                  className="inline-flex items-center gap-2 px-4 py-2 border border-gray-300 text-gray-700 rounded-md hover:bg-gray-50 transition-colors"
                >
                  <Download className="w-4 h-4" />
                  Baixar
                </a>
                <Button
                  variant="ghost"
                  onClick={() => {
                    setShowViewReceiptModal(false);
                    setViewingReceipt(null);
                  }}
                >
                  Fechar
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Manual Approval Modal */}
      {showManualApprovalModal && installmentForApproval && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-lg w-full">
            <div className="p-6">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-gray-900">Aprovar Pagamento Manualmente</h2>
                <button
                  onClick={() => {
                    setShowManualApprovalModal(false);
                    setInstallmentForApproval(null);
                    setNegotiationIdForApproval('');
                  }}
                  className="p-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                  title="Fechar"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="mb-6">
                <p className="text-gray-700 mb-4">
                  Você está prestes a aprovar manualmente o pagamento da seguinte parcela:
                </p>

                <div className="bg-gray-50 rounded-lg p-4 space-y-3">
                  <div className="flex justify-between items-center">
                    <span className="text-gray-600">Parcela</span>
                    <span className="text-gray-900 font-medium">
                      {installmentForApproval.numero}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-gray-600">Vencimento</span>
                    <span className="text-gray-900">
                      {installmentForApproval.dueDate ? formatDate(installmentForApproval.dueDate) : '-'}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-gray-600">Valor</span>
                    <span className="text-gray-900 font-semibold">
                      {formatCurrency(installmentForApproval.valor)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mb-6">
                <p className="text-yellow-800 text-sm">
                  ⚠️ Esta ação irá marcar a parcela como paga sem a necessidade de comprovante.
                  Certifique-se de que o pagamento foi realmente recebido antes de aprovar.
                </p>
              </div>

              <div className="flex gap-3 justify-end">
                <Button
                  variant="outline"
                  icon={X}
                  onClick={() => {
                    setShowManualApprovalModal(false);
                    setInstallmentForApproval(null);
                    setNegotiationIdForApproval('');
                  }}
                >
                  Cancelar
                </Button>
                <Button
                  variant="primary"
                  icon={CheckCircle}
                  onClick={handleManualApproval}
                >
                  Aprovar Pagamento
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
