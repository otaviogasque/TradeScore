'use client';

import { useState, useMemo } from 'react';
import { User } from '@/types';
import { Customer, FinancialTitle } from '@/features/customers/types/customer.types';
import { canEditInModule } from '@/lib/utils/permissions';
import { formatCurrency, formatPhone, formatCPFCNPJ, getStatusColor, getStatusLabel } from '@/lib/utils/formatters';
import { ArrowLeft, Edit2, FileText, ChevronDown, ChevronUp, Plus, Receipt } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useCustomerDetail } from '@/features/customers/hooks/useCustomerDetail';
import { CustomerInstallments } from '@/features/customers/components/CustomerInstallments';
import { CustomerNegotiations } from '@/features/customers/components/CustomerNegotiations';
import { CustomerNotesModal } from '@/features/customers/components/CustomerNotesModal';
import { CustomerReceiptUploadModal } from '@/features/customers/components/CustomerReceiptUploadModal';
import { CustomerViewReceiptModal } from '@/features/customers/components/CustomerViewReceiptModal';
import { CustomerManualApprovalModal } from '@/features/customers/components/CustomerManualApprovalModal';
import { CustomerFinancialTitleModal } from '@/features/customers/components/CustomerFinancialTitleModal';
import { CustomerFinancialTitleEditModal } from '@/features/customers/components/CustomerFinancialTitleEditModal';
import { CustomerFinancialTitles } from '@/features/customers/components/CustomerFinancialTitles';

interface CustomerDetailProps {
    customer: Customer;
    currentUser: User;
    onBack: () => void;
    onEdit: (customer: Customer) => void;
    onCreateNegotiation?: (customer: Customer) => void;
    onShowPaymentLinks?: (customer: Customer, negotiationId?: string) => void;
}

export function CustomerDetail({ customer, currentUser, onBack, onEdit, onCreateNegotiation, onShowPaymentLinks }: CustomerDetailProps) {
    const {
        negotiations, titles, lockInfo, localReceipts, stickyNotes,
        installmentStats, minNegotiationValue, currentDebt, statsLoading,
        getDaysOverdue, handleSaveNotes, handleDeleteNote,
        confirmUploadReceipt, handleViewReceipt, handleManualApproval, handleArchiveNegotiation,
        handleCreateFinancialTitle, handleUpdateFinancialTitle, handleDeleteFinancialTitle, handleRestoreFinancialTitle,
        getRoleColor,
    } = useCustomerDetail(customer, currentUser, onBack);

    const isOperator = currentUser.role === 'operador';
    const lockedByOther = isOperator && !!lockInfo.lockedById && lockInfo.lockedById !== currentUser.id;
    const lockedByName = lockInfo.lockedByName;
    // Alinhado com as roles exigidas pelo POST/PATCH /financial-titles no backend
    // (ver financial-titles.controller.ts) — evita mostrar um botão que vai dar 403.
    const canCreateFinancialTitle = ['admin', 'dev', 'gestor'].includes(currentUser.role);
    // DELETE/restore de título exige ADMIN/DEV no backend — mais restrito que criar/editar.
    const canDeleteFinancialTitle = ['admin', 'dev'].includes(currentUser.role);

    const [showNotesModal, setShowNotesModal] = useState(false);
    const [showDebtSection, setShowDebtSection] = useState(true);
    const [showFinancialTitleModal, setShowFinancialTitleModal] = useState(false);
    const [editingTitle, setEditingTitle] = useState<FinancialTitle | null>(null);

    // Receipt upload (por negociação — o backend ainda não vincula parcelas
    // individuais a uma negociação, ver useCustomerDetail)
    const [showReceiptModal, setShowReceiptModal] = useState(false);
    const [negotiationIdForReceipt, setNegotiationIdForReceipt] = useState('');

    // View receipt
    const [viewingReceiptId, setViewingReceiptId] = useState<string | null>(null);

    // Manual approval (por negociação)
    const [showManualApprovalModal, setShowManualApprovalModal] = useState(false);
    const [negotiationIdForApproval, setNegotiationIdForApproval] = useState('');

    const originalAmount = useMemo(
        () => titles.reduce((sum, t) => sum + (t.totalAmount ?? 0), 0),
        [titles],
    );

    const allInstallments = useMemo(() => titles.flatMap(t => t.installments ?? []), [titles]);

    const handleUploadReceipt = (negotiationId: string) => {
        setNegotiationIdForReceipt(negotiationId);
        setShowReceiptModal(true);
    };

    const handleConfirmReceipt = async (file: File, fileData: string) => {
        if (!negotiationIdForReceipt) return;
        await confirmUploadReceipt(negotiationIdForReceipt, file, fileData);
        setShowReceiptModal(false);
        setNegotiationIdForReceipt('');
    };

    const handleViewReceiptById = (receiptId: string) => {
        setViewingReceiptId(receiptId);
    };

    const handleOpenManualApproval = (negotiationId: string) => {
        setNegotiationIdForApproval(negotiationId);
        setShowManualApprovalModal(true);
    };

    const handleConfirmManualApproval = async () => {
        if (!negotiationIdForApproval) return;
        await handleManualApproval(negotiationIdForApproval);
        setShowManualApprovalModal(false);
        setNegotiationIdForApproval('');
    };

    return (
        <div className="p-4 md:p-6 lg:p-8 bg-[#f5f5f5] min-h-screen">
            {/* Header */}
            <div className="mb-6">
                <div className="flex items-center justify-between gap-4 mb-6">
                    <div className="flex items-center gap-3">
                        <button onClick={onBack} className="p-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors" title="Voltar">
                            <ArrowLeft className="w-5 h-5" />
                        </button>
                        <h1 className="text-black text-[22px] md:text-[36px] font-bold truncate">{customer.name}</h1>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 md:gap-3 justify-end">
                        <span className={`whitespace-nowrap px-3 py-1 rounded-full text-sm font-normal ${getStatusColor(customer.status)}`}>
                            Status: {getStatusLabel(customer.status)}
                        </span>
                        <Button variant="outline" icon={FileText} onClick={() => setShowNotesModal(true)} className="flex-1 sm:flex-initial">
                            Notas
                        </Button>
                        {canEditInModule(currentUser.role, 'customers') && (
                            <Button variant="outline" icon={Edit2} onClick={() => onEdit(customer)} className="flex-1 sm:flex-initial">
                                Editar
                            </Button>
                        )}
                        <div className="flex flex-col items-end gap-1">
                            <Button
                                variant="primary"
                                icon={Plus}
                                onClick={() => onCreateNegotiation?.(customer)}
                                className="flex-1 sm:flex-initial w-full sm:w-auto"
                                disabled={lockedByOther}
                            >
                                <span className="hidden sm:inline">Registrar Negociação</span>
                                <span className="sm:hidden">Nova Negociação</span>
                            </Button>
                            {lockedByOther && (
                                <p className="text-xs text-red-500">Em negociação por {lockedByName}</p>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {/* Stats Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6 mb-6">
                <div className="bg-white rounded-lg border-2 border-gray-300 p-6">
                    <p className="text-[#808080] text-[10px] font-normal uppercase tracking-wide mb-2">Valor Original dos Títulos</p>
                    {statsLoading
                        ? <div className="h-8 w-32 bg-gray-200 rounded animate-pulse" />
                        : <p className="text-gray-900 text-2xl">{formatCurrency(originalAmount)}</p>}
                </div>
                <div className="bg-white rounded-lg border-2 border-gray-300 p-6">
                    <p className="text-[#808080] text-[10px] font-normal uppercase tracking-wide mb-2">Dívida Atual</p>
                    {statsLoading
                        ? <div className="h-8 w-32 bg-gray-200 rounded animate-pulse" />
                        : <p className="text-red-600 text-2xl">{formatCurrency(currentDebt)}</p>}
                    <p className="text-gray-500 text-xs mt-1">Soma das parcelas em aberto</p>
                </div>
                <div className="bg-white rounded-lg border-2 border-gray-300 p-6">
                    <p className="text-[#808080] text-[10px] font-normal uppercase tracking-wide mb-2">Negociação Disponível</p>
                    {statsLoading
                        ? <div className="h-8 w-32 bg-gray-200 rounded animate-pulse" />
                        : <p className="text-green-600 text-2xl">{formatCurrency(minNegotiationValue)}</p>}
                    <p className="text-gray-500 text-xs mt-1">Menor valor disponível</p>
                </div>
            </div>

            {/* Dados Pessoais */}
            <div className="bg-white rounded-lg border-2 border-gray-300 p-4 md:p-6 mb-6">
                <h2 className="text-gray-900 mb-4 text-[18px] md:text-[20px] font-semibold">Dados Pessoais</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6">
                    <div><p className="text-gray-500 text-sm">Nome Completo</p><p className="text-gray-900">{customer.name}</p></div>
                    <div><p className="text-gray-500 text-sm">Email</p><p className="text-gray-900 break-all">{customer.email ?? '-'}</p></div>
                    <div><p className="text-gray-500 text-sm">Telefone</p><p className="text-gray-900">{customer.phone ? formatPhone(customer.phone) : '-'}</p></div>
                    <div><p className="text-gray-500 text-sm">CPF/CNPJ</p><p className="text-gray-900">{customer.cpfCnpj ? formatCPFCNPJ(customer.cpfCnpj) : '-'}</p></div>
                    <div><p className="text-gray-500 text-sm">Profissão</p><p className="text-gray-900">{customer.profession || '-'}</p></div>
                    <div className="sm:col-span-2">
                        <p className="text-gray-500 text-sm">Endereço Completo</p>
                        <p className="text-gray-900">{customer.address}, {customer.city} - {customer.state}, {customer.zipCode}</p>
                    </div>
                    <div><p className="text-gray-500 text-sm">País</p><p className="text-gray-900">{customer.country || '-'}</p></div>
                </div>
            </div>

            {/* Resumo de Títulos */}
            <div className="bg-white rounded-lg border-2 border-gray-300 mb-6">
                <div className="w-full p-4 md:p-6 flex items-center justify-between hover:bg-gray-50 transition-colors">
                    <button
                        onClick={() => setShowDebtSection(!showDebtSection)}
                        className="flex-1 flex items-center gap-2 text-left"
                    >
                        <h2 className="text-gray-900 text-[18px] md:text-[20px] font-semibold">Resumo de Títulos</h2>
                        {showDebtSection ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                    </button>
                    {canCreateFinancialTitle && (
                        <Button
                            variant="outline"
                            size="sm"
                            icon={Receipt}
                            onClick={(e) => { e.stopPropagation(); setShowFinancialTitleModal(true); }}
                        >
                            Nova Dívida
                        </Button>
                    )}
                </div>
                {showDebtSection && (
                    <div className="px-4 md:px-6 pb-4 md:pb-6">
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6">
                            <div><p className="text-gray-500 text-sm">Títulos em Aberto</p><p className="text-gray-900">{customer.titlesCount}</p></div>
                            <div><p className="text-gray-500 text-sm">Tempo de Inadimplência</p><p className="text-gray-900">{getDaysOverdue(customer.oldestOverdueDueDate)} dias</p></div>
                            <div><p className="text-gray-500 text-sm">Parcelas Pendentes</p><p className="text-gray-900">{installmentStats.pendingCount + installmentStats.overdueCount}</p></div>
                            <div><p className="text-gray-500 text-sm">Valor das Parcelas Pendentes</p><p className="text-gray-900">{formatCurrency(installmentStats.totalPending + installmentStats.totalOverdue)}</p></div>
                            <div><p className="text-gray-500 text-sm">Valor Total da Dívida Atualizado</p><p className="text-red-600 text-xl">{formatCurrency(currentDebt)}</p></div>
                        </div>
                    </div>
                )}
            </div>

            <CustomerFinancialTitles
                customerId={customer.id}
                titles={titles}
                canEdit={canCreateFinancialTitle}
                canDelete={canDeleteFinancialTitle}
                canViewDiscarded={canCreateFinancialTitle}
                onEdit={setEditingTitle}
                onDelete={handleDeleteFinancialTitle}
                onRestore={handleRestoreFinancialTitle}
            />

            <CustomerInstallments
                installments={allInstallments}
                installmentStats={installmentStats}
            />

            <CustomerNegotiations
                customer={customer}
                negotiations={negotiations}
                localReceipts={localReceipts}
                onCreateNegotiation={() => onCreateNegotiation?.(customer)}
                onShowPaymentLinks={(negotiationId) => onShowPaymentLinks?.(customer, negotiationId)}
                onUploadReceipt={handleUploadReceipt}
                onViewReceipt={handleViewReceiptById}
                onManualApproval={handleOpenManualApproval}
                onArchiveNegotiation={handleArchiveNegotiation}
                lockedByOther={lockedByOther}
                lockedByName={lockedByName}
            />

            <CustomerNotesModal
                isOpen={showNotesModal}
                onClose={() => setShowNotesModal(false)}
                stickyNotes={stickyNotes}
                getRoleColor={getRoleColor}
                onSaveNote={handleSaveNotes}
                onDeleteNote={handleDeleteNote}
                currentUser={currentUser}
            />

            <CustomerReceiptUploadModal
                isOpen={showReceiptModal}
                onClose={() => {
                    setShowReceiptModal(false);
                    setNegotiationIdForReceipt('');
                }}
                onConfirm={handleConfirmReceipt}
            />

            <CustomerViewReceiptModal
                isOpen={viewingReceiptId !== null}
                receipt={viewingReceiptId ? handleViewReceipt(viewingReceiptId) : null}
                onClose={() => setViewingReceiptId(null)}
            />

            <CustomerManualApprovalModal
                isOpen={showManualApprovalModal}
                onClose={() => {
                    setShowManualApprovalModal(false);
                    setNegotiationIdForApproval('');
                }}
                onConfirm={handleConfirmManualApproval}
            />

            <CustomerFinancialTitleModal
                isOpen={showFinancialTitleModal}
                onClose={() => setShowFinancialTitleModal(false)}
                onConfirm={handleCreateFinancialTitle}
            />

            <CustomerFinancialTitleEditModal
                isOpen={editingTitle !== null}
                title={editingTitle}
                onClose={() => setEditingTitle(null)}
                onConfirm={handleUpdateFinancialTitle}
            />
        </div>
    );
}
