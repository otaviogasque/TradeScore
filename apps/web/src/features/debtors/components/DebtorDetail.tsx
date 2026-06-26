'use client';

import { useState } from 'react';
import { User, Debtor, NegotiationInstallment, Receipt } from '@/types';
import { canEditInModule } from '@/lib/utils/permissions';
import { formatCurrency, formatDate, formatPhone, formatCPFCNPJ, getStatusColor, getStatusLabel } from '@/lib/utils/formatters';
import { ArrowLeft, Edit2, FileText, CheckCircle, ChevronDown, ChevronUp, Plus } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useDebtorDetail } from '@/features/debtors/hooks/useDebtorDetail';
import { DebtorInstallments } from '@/features/debtors/components/DebtorInstallments';
import { DebtorNegotiations } from '@/features/debtors/components/DebtorNegotiations';
import { DebtorNotesModal } from '@/features/debtors/components/DebtorNotesModal';
import { DebtorReceiptUploadModal } from '@/features/debtors/components/DebtorReceiptUploadModal';
import { DebtorViewReceiptModal } from '@/features/debtors/components/DebtorViewReceiptModal';
import { DebtorManualApprovalModal } from '@/features/debtors/components/DebtorManualApprovalModal';

interface DebtorDetailProps {
    debtor: Debtor;
    currentUser: User;
    onBack: () => void;
    onEdit: (debtor: Debtor) => void;
    onCreateNegotiation?: (debtor: Debtor) => void;
    onShowPaymentLinks?: (debtor: Debtor) => void;
}

export function DebtorDetail({ debtor, currentUser, onBack, onEdit, onCreateNegotiation, onShowPaymentLinks }: DebtorDetailProps) {
    const {
        negotiations, localReceipts, stickyNotes,
        installmentStats, minNegotiationValue, currentDebt, canMarkAsPaid,
        getDaysOverdue, handleMarkAsPaid, handleSaveNotes,
        confirmUploadReceipt, handleViewReceipt, handleManualApproval, getRoleColor,
    } = useDebtorDetail(debtor, currentUser, onBack);

    const isOperator = currentUser.role === 'operador';
    const activeNegotiationByOther = isOperator
        ? negotiations.find(n => {
            const createdById = (n as any).createdById as string | undefined;
            return createdById && createdById !== currentUser.id &&
                !['cancelado', 'concluido', 'CANCELLED', 'COMPLETED'].includes(n.status);
          })
        : undefined;
    const lockedByOther = !!activeNegotiationByOther;
    const lockedByName = activeNegotiationByOther?.createdByName ?? null;

    const [showNotesModal, setShowNotesModal] = useState(false);
    const [showDebtSection, setShowDebtSection] = useState(true);

    // Receipt upload
    const [showReceiptModal, setShowReceiptModal] = useState(false);
    const [selectedInstallment, setSelectedInstallment] = useState<NegotiationInstallment | null>(null);
    const [selectedNegotiationId, setSelectedNegotiationId] = useState('');

    // View receipt
    const [viewingReceipt, setViewingReceipt] = useState<Receipt | null>(null);

    // Manual approval
    const [showManualApprovalModal, setShowManualApprovalModal] = useState(false);
    const [installmentForApproval, setInstallmentForApproval] = useState<NegotiationInstallment | null>(null);
    const [negotiationIdForApproval, setNegotiationIdForApproval] = useState('');

    const handleUploadReceipt = (installment: NegotiationInstallment, negotiationId: string) => {
        setSelectedInstallment(installment);
        setSelectedNegotiationId(negotiationId);
        setShowReceiptModal(true);
    };

    const handleConfirmReceipt = async (file: File, fileData: string) => {
        if (!selectedInstallment || !selectedNegotiationId) return;
        await confirmUploadReceipt(selectedInstallment, selectedNegotiationId, file, fileData);
        setShowReceiptModal(false);
        setSelectedInstallment(null);
        setSelectedNegotiationId('');
    };

    const handleViewReceiptById = (receiptId: string) => {
        const receipt = handleViewReceipt(receiptId);
        if (receipt) setViewingReceipt(receipt);
    };

    const handleOpenManualApproval = (installment: NegotiationInstallment, negotiationId: string) => {
        setInstallmentForApproval(installment);
        setNegotiationIdForApproval(negotiationId);
        setShowManualApprovalModal(true);
    };

    const handleConfirmManualApproval = async () => {
        if (!installmentForApproval || !negotiationIdForApproval) return;
        await handleManualApproval(installmentForApproval, negotiationIdForApproval);
        setShowManualApprovalModal(false);
        setInstallmentForApproval(null);
        setNegotiationIdForApproval('');
    };

    return (
        <div className="p-4 md:p-6 lg:p-8 bg-gray-50 min-h-screen">
            {/* Header */}
            <div className="mb-6">
                <div className="flex items-center justify-between gap-4 mb-6">
                    <div className="flex items-center gap-3">
                        <button onClick={onBack} className="p-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors" title="Voltar">
                            <ArrowLeft className="w-5 h-5" />
                        </button>
                        <h1 className="text-gray-900 text-[20px] md:text-[24px] font-semibold truncate">{debtor.name}</h1>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 md:gap-3 justify-end">
                        <span className={`px-3 py-1 rounded-full text-xs md:text-sm ${getStatusColor(debtor.status)}`}>
                            Status: {getStatusLabel(debtor.status)}
                        </span>
                        {canMarkAsPaid && currentUser.role !== 'operador' && (
                            <Button variant="outline" icon={CheckCircle} onClick={handleMarkAsPaid} className="border-green-600 text-green-600 hover:bg-green-50 flex-1 sm:flex-initial">
                                <span className="hidden sm:inline">Marcar como Adimplente</span>
                                <span className="sm:hidden">Adimplente</span>
                            </Button>
                        )}
                        <Button variant="outline" icon={FileText} onClick={() => setShowNotesModal(true)} className="flex-1 sm:flex-initial">
                            Notas
                        </Button>
                        {canEditInModule(currentUser.role, 'debtors') && (
                            <Button variant="outline" icon={Edit2} onClick={() => onEdit(debtor)} className="flex-1 sm:flex-initial">
                                Editar
                            </Button>
                        )}
                        <div className="flex flex-col items-end gap-1">
                            <Button
                                variant="primary"
                                icon={Plus}
                                onClick={() => onCreateNegotiation?.(debtor)}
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
                    <div><p className="text-gray-500 text-sm">Nome Completo</p><p className="text-gray-900">{debtor.name}</p></div>
                    <div><p className="text-gray-500 text-sm">Email</p><p className="text-gray-900 break-all">{debtor.email}</p></div>
                    <div><p className="text-gray-500 text-sm">Telefone</p><p className="text-gray-900">{formatPhone(debtor.phone)}</p></div>
                    <div><p className="text-gray-500 text-sm">CPF/CNPJ</p><p className="text-gray-900">{formatCPFCNPJ(debtor.cpfCnpj)}</p></div>
                    <div><p className="text-gray-500 text-sm">Profissão</p><p className="text-gray-900">{debtor.profession || '-'}</p></div>
                    <div className="sm:col-span-2">
                        <p className="text-gray-500 text-sm">Endereço Completo</p>
                        <p className="text-gray-900">{debtor.address}, {debtor.city} - {debtor.state}, {debtor.zipCode}</p>
                    </div>
                    <div><p className="text-gray-500 text-sm">País</p><p className="text-gray-900">{debtor.country || '-'}</p></div>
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
                            <div><p className="text-gray-500 text-sm">Produto Adquirido</p><p className="text-gray-900">{debtor.product || '-'}</p></div>
                            <div><p className="text-gray-500 text-sm">Valor Original da Compra</p><p className="text-gray-900">{formatCurrency(debtor.debtAmount)}</p></div>
                            <div><p className="text-gray-500 text-sm">Data da Compra</p><p className="text-gray-900">{formatDate(debtor.debtDate)}</p></div>
                            <div><p className="text-gray-500 text-sm">Tempo de Inadimplência</p><p className="text-gray-900">{getDaysOverdue(debtor.debtDate)} dias</p></div>
                            <div><p className="text-gray-500 text-sm">Parcelas Pendentes</p><p className="text-gray-900">{installmentStats.pendingCount + installmentStats.overdueCount}</p></div>
                            <div><p className="text-gray-500 text-sm">Valor das Parcelas Pendentes</p><p className="text-gray-900">{formatCurrency(installmentStats.totalPending + installmentStats.totalOverdue)}</p></div>
                            <div><p className="text-gray-500 text-sm">Juros Acumulados</p><p className="text-gray-900">{formatCurrency(installmentStats.totalFees)}</p></div>
                            <div><p className="text-gray-500 text-sm">Total de Multas</p><p className="text-gray-900">{formatCurrency(installmentStats.totalFines)}</p></div>
                            <div><p className="text-gray-500 text-sm">Valor Total da Dívida Atualizado</p><p className="text-red-600 text-xl">{formatCurrency(currentDebt)}</p></div>
                        </div>
                    </div>
                )}
            </div>

            <DebtorInstallments
                installments={debtor.installments || []}
                installmentStats={installmentStats}
                currentDebt={currentDebt}
            />

            <DebtorNegotiations
                debtor={debtor}
                negotiations={negotiations}
                localReceipts={localReceipts}
                onCreateNegotiation={() => onCreateNegotiation?.(debtor)}
                onShowPaymentLinks={() => onShowPaymentLinks?.(debtor)}
                onUploadReceipt={handleUploadReceipt}
                onViewReceipt={handleViewReceiptById}
                onManualApproval={handleOpenManualApproval}
            />

            <DebtorNotesModal
                isOpen={showNotesModal}
                onClose={() => setShowNotesModal(false)}
                stickyNotes={stickyNotes}
                getRoleColor={getRoleColor}
                onSaveNote={handleSaveNotes}
            />

            <DebtorReceiptUploadModal
                isOpen={showReceiptModal}
                installment={selectedInstallment}
                onClose={() => {
                    setShowReceiptModal(false);
                    setSelectedInstallment(null);
                    setSelectedNegotiationId('');
                }}
                onConfirm={handleConfirmReceipt}
            />

            <DebtorViewReceiptModal
                isOpen={viewingReceipt !== null}
                receipt={viewingReceipt}
                onClose={() => setViewingReceipt(null)}
            />

            <DebtorManualApprovalModal
                isOpen={showManualApprovalModal}
                installment={installmentForApproval}
                onClose={() => {
                    setShowManualApprovalModal(false);
                    setInstallmentForApproval(null);
                    setNegotiationIdForApproval('');
                }}
                onConfirm={handleConfirmManualApproval}
            />
        </div>
    );
}
