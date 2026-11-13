'use client';

import { useState, useMemo } from 'react';
import { User } from '@/types';
import { Customer, FinancialTitle } from '@/features/customers/types/customer.types';
import { canEditInModule } from '@/lib/utils/permissions';
import { formatCurrency, formatPhone, formatCPFCNPJ, getStatusVariant, getStatusLabel } from '@/lib/utils/formatters';
import { ArrowLeft, Edit2, FileText, ChevronDown, ChevronUp, Plus, Receipt, Ban, RotateCcw, FastForward } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { useCustomerDetail } from '@/features/customers/hooks/useCustomerDetail';
import { CustomerInstallments } from '@/features/customers/components/CustomerInstallments';
import { useInstallmentReceipts } from '@/features/customers/hooks/useInstallmentReceipts';
import { customersService } from '@/features/customers/services/customers.service';
import { CustomerNegotiations } from '@/features/customers/components/CustomerNegotiations';
import { CustomerNotesModal } from '@/features/customers/components/CustomerNotesModal';
import { CustomerReceiptUploadModal } from '@/features/customers/components/CustomerReceiptUploadModal';
import { CustomerViewReceiptModal } from '@/features/customers/components/CustomerViewReceiptModal';
import { CustomerManualApprovalModal } from '@/features/customers/components/CustomerManualApprovalModal';
import { CustomerFinancialTitleModal } from '@/features/customers/components/CustomerFinancialTitleModal';
import { CustomerFinancialTitleEditModal } from '@/features/customers/components/CustomerFinancialTitleEditModal';
import { CustomerFinancialTitles } from '@/features/customers/components/CustomerFinancialTitles';
import { CustomerAddresses } from '@/features/customers/components/CustomerAddresses';
import { CustomerBlacklistModal } from '@/features/customers/components/CustomerBlacklistModal';

interface CustomerDetailProps {
    customer: Customer;
    currentUser: User;
    onBack: () => void;
    onEdit: (customer: Customer) => void;
    onCreateNegotiation?: (customer: Customer) => void;
    onShowPaymentLinks?: (customer: Customer, negotiationId?: string) => void;
    onCustomerChanged?: (customer: Customer) => void;
    /**
     * Tela Antecipação: troca "Registrar Negociação" por "Adiantar Parcelas",
     * que abre a negociação só com as parcelas a vencer.
     */
    onAdvanceInstallments?: (customer: Customer) => void;
}

// Data curta pt-BR sem passar por new Date().toLocaleDateString() sem locale (que
// segue o do navegador e sairia em mm/dd/aaaa em máquina configurada em inglês).
const formatarData = (iso: string) => {
    const d = new Date(iso);
    return isNaN(d.getTime()) ? '-' : d.toLocaleDateString('pt-BR');
};

export function CustomerDetail({ customer, currentUser, onBack, onEdit, onCreateNegotiation, onShowPaymentLinks, onCustomerChanged, onAdvanceInstallments }: CustomerDetailProps) {
    const {
        negotiations, titles, lockInfo, localReceipts, stickyNotes,
        installmentStats, minNegotiationValue, currentDebt, statsLoading,
        getDaysOverdue, handleSaveNotes, handleDeleteNote,
        confirmUploadReceipt, handleViewReceipt, handleManualApproval, handleArchiveNegotiation,
        handleCreateFinancialTitle, handleUpdateFinancialTitle, handleDeleteFinancialTitle, handleRestoreFinancialTitle,
        getRoleColor,
        blacklist, blacklistSaving, handleAddToBlacklist, handleRemoveFromBlacklist,
        lastChargeAt, lastChargeLoaded, reloadTitles,
    } = useCustomerDetail(customer, currentUser, onBack, onCustomerChanged);
    // Comprovante de parcela já paga por fora: validar dá baixa na parcela, então
    // recarrega as parcelas e avisa a lista (o valor em aberto do aluno muda).
    const installmentReceipts = useInstallmentReceipts(customer.id, customer.name, () => {
        reloadTitles();
        customersService.get(customer.id).then((updated: Customer) => onCustomerChanged?.(updated)).catch(() => {});
    });

    const isOperator = currentUser.role === 'operador';
    const lockedByOther = isOperator && !!lockInfo.lockedById && lockInfo.lockedById !== currentUser.id;
    const lockedByName = lockInfo.lockedByName;
    // Alinhado com as roles exigidas pelo POST/PATCH /financial-titles no backend
    // (ver financial-titles.controller.ts) — evita mostrar um botão que vai dar 403.
    const canCreateFinancialTitle = ['admin', 'dev', 'gestor'].includes(currentUser.role);
    // Editar o CADASTRO do aluno exige ADMIN/DEV/MANAGER (PUT /customers/:id) —
    // checado por papel, e não por canEditInModule('customers'), porque essa mesma
    // permissão libera o bloco de Endereços, que o operador PODE editar (as rotas
    // /customers/:id/addresses não têm @Roles). Antes disso o botão "Editar"
    // aparecia para o operador, que preenchia o formulário inteiro e só descobria
    // o bloqueio ao salvar. Decidido em 14/08/2026 esconder o botão em vez de
    // ampliar o acesso.
    const canEditCustomer = ['admin', 'dev', 'gestor'].includes(currentUser.role);
    // Aprovação manual exige a permissão `mark_adimplente` (POST
    // /negotiations/:id/manual-approval). Lê effectivePermissions em vez de
    // deduzir do papel: essa chave é ajustável por usuário (ver Usuários >
    // Permissões do Perfil), então um operador pode tê-la liberada por exceção.
    // Sem effectivePermissions carregado, cai no padrão do papel.
    const canApproveManually = currentUser.effectivePermissions
        ? currentUser.effectivePermissions.mark_adimplente
        : ['admin', 'dev', 'gestor'].includes(currentUser.role);
    // DELETE/restore de título exige ADMIN/DEV no backend — mais restrito que criar/editar.
    const canDeleteFinancialTitle = ['admin', 'dev'].includes(currentUser.role);
    // POST/DELETE /customers/:id/blacklist exige ADMIN/DEV/MANAGER. O operador VÊ a
    // marca e o motivo (precisa saber por que não consegue cobrar), mas não marca
    // nem desmarca — blacklist tira um cliente da fila de receita.
    const canManageBlacklist = ['admin', 'dev', 'gestor'].includes(currentUser.role);
    const isBlacklisted = !!blacklist;

    const [showNotesModal, setShowNotesModal] = useState(false);
    const [blacklistModalMode, setBlacklistModalMode] = useState<'adicionar' | 'remover' | null>(null);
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

    const handleConfirmReceipt = async (file: File, fileData: string, notes?: string) => {
        if (!negotiationIdForReceipt) return;
        await confirmUploadReceipt(negotiationIdForReceipt, file, fileData, notes);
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
        <div className="p-4 md:p-6 lg:p-8 bg-light-200 min-h-screen">
            {/* Header */}
            <div className="mb-6">
                <div className="flex items-center justify-between gap-4 mb-6">
                    <div className="flex items-center gap-3">
                        <button onClick={onBack} className="p-2 text-text-secondary hover:bg-light-200 rounded-sm transition-colors" title="Voltar">
                            <ArrowLeft className="w-5 h-5" />
                        </button>
                        <h1 className="text-black text-heading-xl truncate">{customer.name}</h1>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 md:gap-3 justify-end">
                        <Badge variant={getStatusVariant(customer.status)}>
                            Status: {getStatusLabel(customer.status)}
                        </Badge>
                        {isBlacklisted && (
                            <Badge variant="danger" icon={Ban} title="Negociação e cobrança bloqueadas para este aluno">
                                Blacklist
                            </Badge>
                        )}
                        <Button variant="outline" icon={FileText} onClick={() => setShowNotesModal(true)} className="flex-1 sm:flex-initial">
                            Notas
                        </Button>
                        {canEditCustomer && (
                            <Button variant="outline" icon={Edit2} onClick={() => onEdit(customer)} className="flex-1 sm:flex-initial">
                                Editar
                            </Button>
                        )}
                        {canManageBlacklist && (
                            <Button
                                variant="outline"
                                icon={isBlacklisted ? RotateCcw : Ban}
                                onClick={() => setBlacklistModalMode(isBlacklisted ? 'remover' : 'adicionar')}
                                className="flex-1 sm:flex-initial"
                            >
                                {isBlacklisted ? 'Remover da Blacklist' : 'Blacklist'}
                            </Button>
                        )}
                        {/* Também no topo, ao lado de Registrar Negociação: lá embaixo, no
                            Resumo de Títulos (que segue com o botão), ficava abaixo de
                            cards, dados pessoais e endereços — difícil de achar. */}
                        {canCreateFinancialTitle && (
                            <Button variant="outline" icon={Receipt} onClick={() => setShowFinancialTitleModal(true)} className="flex-1 sm:flex-initial">
                                Nova Dívida
                            </Button>
                        )}
                        <div className="flex flex-col items-end gap-1">
                            {/* O botão fica desabilitado nos dois casos, mas a explicação
                                vem SEMPRE junto: botão desabilitado não dispara hover, então
                                tooltip em `title` nunca apareceria. */}
                            {onAdvanceInstallments ? (
                                <Button
                                    variant="primary"
                                    icon={FastForward}
                                    onClick={() => onAdvanceInstallments(customer)}
                                    className="flex-1 sm:flex-initial w-full sm:w-auto"
                                    disabled={lockedByOther || isBlacklisted}
                                >
                                    Adiantar Parcelas
                                </Button>
                            ) : (
                                <Button
                                    variant="primary"
                                    icon={Plus}
                                    onClick={() => onCreateNegotiation?.(customer)}
                                    className="flex-1 sm:flex-initial w-full sm:w-auto"
                                    disabled={lockedByOther || isBlacklisted}
                                >
                                    <span className="hidden sm:inline">Registrar Negociação</span>
                                    <span className="sm:hidden">Nova Negociação</span>
                                </Button>
                            )}
                            {isBlacklisted ? (
                                <p className="text-caption text-status-red">Bloqueado: aluno na blacklist</p>
                            ) : lockedByOther ? (
                                <p className="text-caption text-status-red">Em negociação por {lockedByName}</p>
                            ) : null}
                        </div>
                    </div>
                </div>

                {/* Faixa de blacklist: o motivo tem de estar na tela, não escondido num
                    tooltip. Quem topa no bloqueio é o operador, que não pode desmarcar —
                    precisa saber o que dizer ao pedir revisão. */}
                {isBlacklisted && (
                    <div className="bg-status-red/10 border-2 border-status-red rounded-sm p-4 flex items-start gap-3">
                        <Ban className="w-5 h-5 text-status-red shrink-0 mt-0.5" />
                        <div className="min-w-0">
                            <p className="text-black">
                                Aluno na blacklist — negociação, cobrança e link de pagamento estão bloqueados.
                            </p>
                            {blacklist?.reason && (
                                <p className="text-black text-body-md mt-1">
                                    <span className="text-text-secondary">Motivo:</span> {blacklist.reason}
                                </p>
                            )}
                            <p className="text-text-secondary text-caption mt-1">
                                {blacklist?.byName ? `Marcado por ${blacklist.byName}` : 'Marcado'}
                                {blacklist?.at ? ` em ${formatarData(blacklist.at)}` : ''}
                                {canManageBlacklist ? '.' : '. Para reverter, fale com um gestor ou administrador.'}
                            </p>
                        </div>
                    </div>
                )}
            </div>

            {/* Stats Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6 mb-6">
                <div className="bg-white rounded-sm border-2 border-light-400 p-6">
                    <p className="text-text-secondary text-label uppercase tracking-wide mb-2">Valor Original dos Títulos</p>
                    {statsLoading
                        ? <div className="h-8 w-32 bg-light-400 rounded-sm animate-pulse" />
                        : <p className="text-text-primary text-title-lg">{formatCurrency(originalAmount)}</p>}
                </div>
                <div className="bg-white rounded-sm border-2 border-light-400 p-6">
                    <p className="text-text-secondary text-label uppercase tracking-wide mb-2">Dívida Atual</p>
                    {statsLoading
                        ? <div className="h-8 w-32 bg-light-400 rounded-sm animate-pulse" />
                        : <p className="text-status-red text-title-lg">{formatCurrency(currentDebt)}</p>}
                    <p className="text-text-secondary text-caption mt-1">Soma das parcelas em aberto</p>
                </div>
                <div className="bg-white rounded-sm border-2 border-light-400 p-6">
                    <p className="text-text-secondary text-label uppercase tracking-wide mb-2">Negociação Disponível</p>
                    {statsLoading
                        ? <div className="h-8 w-32 bg-light-400 rounded-sm animate-pulse" />
                        : <p className="text-status-green text-title-lg">{formatCurrency(minNegotiationValue)}</p>}
                    <p className="text-text-secondary text-caption mt-1">Menor valor disponível</p>
                </div>
            </div>

            {/* Dados Pessoais */}
            <div className="bg-white rounded-sm border-2 border-light-400 p-4 md:p-6 mb-6">
                <h2 className="text-text-primary mb-4 text-title-md md:text-title-lg">Dados Pessoais</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6">
                    <div><p className="text-text-secondary text-body-md">Nome Completo</p><p className="text-text-primary">{customer.name}</p></div>
                    <div><p className="text-text-secondary text-body-md">Email</p><p className="text-text-primary break-all">{customer.email ?? '-'}</p></div>
                    <div><p className="text-text-secondary text-body-md">Telefone</p><p className="text-text-primary">{customer.phone ? formatPhone(customer.phone) : '-'}</p></div>
                    <div><p className="text-text-secondary text-body-md">CPF/CNPJ</p><p className="text-text-primary">{customer.cpfCnpj ? formatCPFCNPJ(customer.cpfCnpj) : '-'}</p></div>
                    <div><p className="text-text-secondary text-body-md">Profissão</p><p className="text-text-primary">{customer.profession || '-'}</p></div>
                </div>
            </div>

            {/* Endereços — bloco próprio porque agora são vários por cliente.
                A linha "Endereço Completo" que existia aqui saiu: ela lia os campos
                legados de `customers`, que hoje são só espelho do principal. Mostrar
                os dois seria repetir a mesma informação em dois lugares, com risco de
                divergirem visualmente. */}
            <CustomerAddresses
                customerId={customer.id}
                canEdit={canEditInModule(currentUser.role, 'customers')}
            />

            {/* Resumo de Títulos */}
            <div className="bg-white rounded-sm border-2 border-light-400 mb-6">
                <div className="w-full p-4 md:p-6 flex items-center justify-between hover:bg-light-200 transition-colors">
                    <button
                        onClick={() => setShowDebtSection(!showDebtSection)}
                        className="flex-1 flex items-center gap-2 text-left"
                    >
                        <h2 className="text-text-primary text-title-md md:text-title-lg">Resumo de Títulos</h2>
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
                            <div><p className="text-text-secondary text-body-md">Títulos em Aberto</p><p className="text-text-primary">{customer.titlesCount}</p></div>
                            <div><p className="text-text-secondary text-body-md">Tempo de Inadimplência</p><p className="text-text-primary">{getDaysOverdue(customer.oldestOverdueDueDate)} dias</p></div>
                            {/* Cobrança mais recente emitida para o aluno, em qualquer forma
                                de pagamento e qualquer status — inclusive cancelada, que
                                também foi uma cobrança emitida. Não é "último contato": ligação
                                e mensagem ficam nas Notas. */}
                            <div>
                                <p className="text-text-secondary text-body-md">Data Última Cobrança</p>
                                {!lastChargeLoaded
                                    ? <div className="h-6 w-24 bg-light-400 rounded-sm animate-pulse" />
                                    : lastChargeAt
                                        ? <p className="text-text-primary">{formatarData(lastChargeAt)}</p>
                                        : <p className="text-text-secondary">Nunca cobrado</p>}
                            </div>
                            <div><p className="text-text-secondary text-body-md">Parcelas Pendentes</p><p className="text-text-primary">{installmentStats.pendingCount + installmentStats.overdueCount}</p></div>
                            <div><p className="text-text-secondary text-body-md">Valor das Parcelas Pendentes</p><p className="text-text-primary">{formatCurrency(installmentStats.totalPending + installmentStats.totalOverdue)}</p></div>
                            <div><p className="text-text-secondary text-body-md">Valor Total da Dívida Atualizado</p><p className="text-status-red text-title-lg">{formatCurrency(currentDebt)}</p></div>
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
                receiptActions={{
                    ...installmentReceipts,
                    // Mesmas regras do comprovante de negociação: qualquer um envia
                    // (POST /receipts), só ADMIN/DEV/MANAGER valida (PATCH :id/status).
                    canUpload: true,
                    canReview: ['admin', 'dev', 'gestor'].includes(currentUser.role),
                }}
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
                blacklisted={isBlacklisted}
                canApproveManually={canApproveManually}
            />

            {/* Renderizado só quando aberto: o desmonte limpa o motivo digitado. */}
            {blacklistModalMode && (
                <CustomerBlacklistModal
                    mode={blacklistModalMode}
                    customerName={customer.name}
                    currentReason={blacklist?.reason}
                    saving={blacklistSaving}
                    onClose={() => setBlacklistModalMode(null)}
                    onConfirm={(reason) =>
                        blacklistModalMode === 'remover'
                            ? handleRemoveFromBlacklist()
                            : handleAddToBlacklist(reason)
                    }
                />
            )}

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
