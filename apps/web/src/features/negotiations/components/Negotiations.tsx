'use client';

import { useState, useMemo, useEffect, useCallback } from 'react';
import { toast } from 'sonner';
import { User, Negotiation, Customer } from '@/types';
import { negotiationsService } from '@/features/negotiations/services/negotiations.service';
import { auditService } from '@/features/audit/services/audit.service';
import { canExportFromModule } from '@/lib/utils/permissions';
import { formatCurrency, formatDate, formatCPFCNPJ, formatPhone } from '@/lib/utils/formatters';
import { Download, Plus, Archive, ArrowLeft, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Modal, ModalFooter } from '@/components/ui/Modal';
import { FloatingLabelTextarea } from '@/components/ui/FloatingLabelInput';
import { NegotiationFilters, AdvancedFilters } from './NegotiationFilters';
import { NegotiationTable } from './NegotiationTable';
import { PageShell, PageBar } from '@/components/layout/PageShell';
import { downloadCsv } from '@/lib/utils/csv';
import { requiresInstallmentsApproval } from '@/features/negotiations/utils/installments-approval';

interface NegotiationsProps {
    currentUser: User;
    onViewCustomer: (customerId: string) => void;
    onViewPaymentLinks?: (customerId: string, negotiationId: string) => void;
    onCreateNegotiation?: () => void;
}

const EMPTY_FILTERS: AdvancedFilters = {
    status: [],
    paymentMethods: [],
    dataInicio: '',
    dataFim: '',
    valorMin: '',
    valorMax: '',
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

export function Negotiations({ currentUser, onViewCustomer, onViewPaymentLinks, onCreateNegotiation }: NegotiationsProps) {
    const [negotiations, setNegotiationsState] = useState<Negotiation[]>([]);
    // "discarded" mostra as negociações descartadas (soft-delete). "Aguardando
    // aprovação de desconto" NÃO é mais uma tela separada — virou um filtro
    // clicável (onlyPendingDiscount) sobre a própria lista de ativas.
    const [viewMode, setViewMode] = useState<'active' | 'discarded'>('active');
    const [onlyPendingDiscount, setOnlyPendingDiscount] = useState(false);

    const fetchNegotiations = useCallback(() => {
        const request = viewMode === 'discarded' ? negotiationsService.listDiscarded() : negotiationsService.list();
        request.then((data: Negotiation[]) => setNegotiationsState(data)).catch(() => {
            toast.error(viewMode === 'discarded' ? 'Erro ao carregar negociações descartadas.' : 'Erro ao carregar negociações.');
        });
    }, [viewMode]);

    useEffect(() => { fetchNegotiations(); }, [fetchNegotiations]);

    // Cliente vem embutido em cada negociação (ver negotiations.repository —
    // include customer). Derivamos a lista de clientes daqui em vez de baixar a
    // base inteira de clientes só pra resolver nome/email por linha.
    const customers = useMemo(() => {
        const byId = new Map<string, Customer>();
        for (const neg of negotiations) {
            if (neg.customer && !byId.has(neg.customer.id)) byId.set(neg.customer.id, neg.customer);
        }
        return Array.from(byId.values());
    }, [negotiations]);

    const paymentMethodOptions = useMemo(() => {
        const values = new Set<string>();
        negotiations.forEach(neg => neg.paymentMethods?.forEach(m => values.add(m)));
        return Array.from(values).sort((a, b) => a.localeCompare(b, 'pt-BR'));
    }, [negotiations]);

    const handleDelete = async (negotiation: Negotiation) => {
        if (!window.confirm('Descartar esta negociação? Ela sai da lista, mas pode ser restaurada depois em "Negociações Descartadas".')) return;
        try {
            await negotiationsService.remove(negotiation.id);
            toast.success('Negociação descartada.');
            auditService.create({
                action: 'Descartar Negociação',
                module: 'negociações',
                entityId: negotiation.id,
                details: `Negociação #${negotiation.id.slice(0, 8)} descartada.`,
            });
            fetchNegotiations();
        } catch {
            toast.error('Erro ao descartar negociação. Tente novamente.');
        }
    };

    // Encerrar: pede o motivo num modal em vez de window.confirm, porque o motivo
    // é registrado nas observações da negociação e vai para a notificação dos
    // gestores — texto livre não cabe num confirm do navegador.
    const [closingNegotiation, setClosingNegotiation] = useState<Negotiation | null>(null);
    const [closeReason, setCloseReason] = useState('');
    const [isClosing, setIsClosing] = useState(false);

    const handleConfirmClose = async () => {
        if (!closingNegotiation || isClosing) return;
        setIsClosing(true);
        try {
            await negotiationsService.close(closingNegotiation.id, closeReason.trim() || undefined);
            toast.success('Negociação encerrada.');
            auditService.create({
                action: 'Encerrar Negociação',
                module: 'negociações',
                entityId: closingNegotiation.id,
                details: `Negociação #${closingNegotiation.id.slice(0, 8)} encerrada${closeReason.trim() ? `: ${closeReason.trim()}` : '.'}`,
            });
            setClosingNegotiation(null);
            setCloseReason('');
            fetchNegotiations();
        } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Erro ao encerrar a negociação. Tente novamente.');
        } finally {
            setIsClosing(false);
        }
    };

    const handleRestore = async (negotiation: Negotiation) => {
        try {
            await negotiationsService.restore(negotiation.id);
            toast.success('Negociação restaurada.');
            auditService.create({
                action: 'Restaurar Negociação',
                module: 'negociações',
                entityId: negotiation.id,
                details: `Negociação #${negotiation.id.slice(0, 8)} restaurada.`,
            });
            fetchNegotiations();
        } catch {
            toast.error('Erro ao restaurar negociação. Tente novamente.');
        }
    };

    const handleReviewDiscount = async (negotiation: Negotiation, decision: 'approved' | 'rejected') => {
        try {
            await negotiationsService.reviewDiscountApproval(negotiation.id, decision);
            // Mesma aprovação serve a desconto acima do teto e a parcelamento em 24x+.
            // O nome da ação no log fica igual para não quebrar filtros/relatórios.
            const longInstallments = requiresInstallmentsApproval(negotiation.plannedInstallments);
            toast.success(longInstallments
                ? (decision === 'approved' ? 'Negociação aprovada.' : 'Negociação rejeitada.')
                : (decision === 'approved' ? 'Desconto aprovado.' : 'Desconto rejeitado.'));
            auditService.create({
                action: decision === 'approved' ? 'Aprovar Desconto' : 'Rejeitar Desconto',
                module: 'negociações',
                entityId: negotiation.id,
                details: longInstallments
                    ? `Negociação #${negotiation.id.slice(0, 8)} (parcelamento em ${negotiation.plannedInstallments}x) ${decision === 'approved' ? 'aprovada' : 'rejeitada'}.`
                    : `Desconto da negociação #${negotiation.id.slice(0, 8)} ${decision === 'approved' ? 'aprovado' : 'rejeitado'}.`,
            });
            fetchNegotiations();
        } catch {
            toast.error('Erro ao revisar a aprovação. Tente novamente.');
        }
    };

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
                const customer = customers.find(c => c.id === neg.customerId);
                if (!customer) return false;
                return (
                    customer.name.toLowerCase().includes(term) ||
                    (customer.email ?? '').toLowerCase().includes(term) ||
                    (customer.phone ?? '').includes(searchTerm) ||
                    (customer.cpfCnpj ?? '').includes(searchTerm)
                );
            });
        }

        if (advancedFilters.status.length > 0) {
            const statusValues = advancedFilters.status.map(l => STATUS_LABEL_TO_VALUE[l] || l);
            filtered = filtered.filter(neg => statusValues.includes(neg.status));
        }

        if (advancedFilters.paymentMethods.length > 0) {
            filtered = filtered.filter(neg =>
                (neg.paymentMethods ?? []).some(m => advancedFilters.paymentMethods.includes(m)),
            );
        }

        if (advancedFilters.dataInicio) {
            filtered = filtered.filter(neg => neg.createdAt >= advancedFilters.dataInicio);
        }

        if (advancedFilters.dataFim) {
            filtered = filtered.filter(neg => neg.createdAt <= advancedFilters.dataFim);
        }

        if (advancedFilters.valorMin) {
            const min = parseFloat(advancedFilters.valorMin);
            filtered = filtered.filter(neg => (neg.originalAmount ?? 0) >= min);
        }

        if (advancedFilters.valorMax) {
            const max = parseFloat(advancedFilters.valorMax);
            filtered = filtered.filter(neg => (neg.originalAmount ?? 0) <= max);
        }

        // Filtro "Aguardando Aprovação": mostra só as que o backend marcou como
        // PENDING (desconto acima do limite configurado ou parcelamento em 24x+). É
        // esse flag, não uma regra no front, que define quem precisa de aprovação.
        if (onlyPendingDiscount) {
            filtered = filtered.filter(neg => neg.discountApprovalStatus === 'PENDING');
        }

        filtered.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        return filtered;
    }, [negotiations, searchTerm, advancedFilters, customers, onlyPendingDiscount]);

    const handleSearchChange = (value: string) => {
        setSearchTerm(value);
        setCurrentPage(1);
    };

    // Volta pra primeira página sempre que o filtro muda — antes isso dependia
    // do clique em "Aplicar Filtros" (removido: a filtragem já é reativa).
    const handleAdvancedFiltersChange = (filters: AdvancedFilters) => {
        setAdvancedFilters(filters);
        setCurrentPage(1);
    };

    const handleClearFilters = () => {
        setAdvancedFilters(EMPTY_FILTERS);
        setCurrentPage(1);
    };

    const handleExport = () => {
        if (!canExportFromModule(currentUser.role, 'negotiations')) {
            toast.error('Você não tem permissão para exportar dados de negociações.');
            return;
        }

        const headers = [
            'Status', 'Data de Negociação', 'Nome do Cliente', 'Email', 'Telefone',
            'CPF/CNPJ', 'Valor Original', 'Valor Negociado', 'Desconto',
            'Valor Recuperado', 'Saldo Remanescente', 'Percentual Pago', 'Parcelas', 'Criado Por',
        ];

        const rows = filteredNegotiations.map(neg => {
            const customer = customers.find(c => c.id === neg.customerId);
            const originalAmount = neg.originalAmount ?? 0;
            const proposedAmount = neg.proposedAmount ?? 0;
            const valorRecuperado = neg.amountRecovered || 0;
            const saldoRemanescente = neg.remainingBalance ?? (proposedAmount - valorRecuperado);
            const percentualPago = proposedAmount > 0 ? (valorRecuperado / proposedAmount) * 100 : 0;
            return [
                STATUS_VALUE_TO_LABEL[neg.status] || neg.status,
                formatDate(neg.createdAt),
                customer?.name || 'N/A',
                customer?.email || 'N/A',
                customer ? formatPhone(customer.phone ?? '') : 'N/A',
                customer ? formatCPFCNPJ(customer.cpfCnpj ?? '') : 'N/A',
                formatCurrency(originalAmount),
                formatCurrency(proposedAmount),
                formatCurrency(neg.discountAmount || 0),
                formatCurrency(valorRecuperado),
                formatCurrency(saldoRemanescente),
                `${percentualPago.toFixed(1)}%`,
                neg.plannedInstallments,
                neg.createdByName || 'N/A',
            ];
        });

        // Antes: `"${cell}"` — aspas por fora, mas aspas internas sem dobrar (um nome
        // com aspas quebrava a linha) e nenhuma neutralização de fórmula. Ver
        // lib/utils/csv.ts.
        downloadCsv(`negociacoes_${new Date().toISOString().split('T')[0]}.csv`, [headers, ...rows], ',');

        auditService.create({
            action: 'Exportar Negociações',
            module: 'negociações',
            details: `Exportadas ${filteredNegotiations.length} negociações`,
        });
    };

    // Alinhado com as roles exigidas pelos endpoints no backend (ver
    // negotiations.controller.ts): listar descartadas aceita ADMIN/DEV/MANAGER,
    // descartar/restaurar só ADMIN/DEV — evita mostrar um botão que vai dar 403.
    const canViewDiscarded = ['admin', 'dev', 'gestor'].includes(currentUser.role);
    const canDeleteOrRestore = ['admin', 'dev'].includes(currentUser.role);
    // Mesma checagem de @Roles('ADMIN','DEV','MANAGER') em PUT
    // /negotiations/:id/discount-approval — evita mostrar a aba/botões pra quem
    // vai receber 403 do backend.
    const canReviewDiscount = ['admin', 'dev', 'gestor'].includes(currentUser.role);
    // Mesma checagem de @Roles('ADMIN','DEV','MANAGER') em PUT /negotiations/:id/close.
    const canCloseNegotiation = ['admin', 'dev', 'gestor'].includes(currentUser.role);

    return (
        <PageShell>
            <PageBar className="flex flex-wrap items-center justify-between gap-4 mb-6">
                <div>
                    <h1 className="text-black text-heading-xl mb-2">
                        {viewMode === 'discarded' ? 'Negociações Descartadas' : 'Gestão de Negociações'}
                    </h1>
                    <p className="text-text-secondary">
                        {filteredNegotiations.length} negociação(ões) encontrada(s)
                    </p>
                </div>
                <div className="flex flex-wrap gap-3">
                    {canReviewDiscount && viewMode === 'active' && (
                        // Toggle Ativado/Desativado (cores invertidas quando ativo) —
                        // filtra a lista, não navega para outra tela.
                        <Button
                            variant={onlyPendingDiscount ? 'primary' : 'outline'}
                            size="md"
                            icon={AlertCircle}
                            onClick={() => { setOnlyPendingDiscount(v => !v); setCurrentPage(1); }}
                        >
                            Aguardando Aprovação
                        </Button>
                    )}
                    {canViewDiscarded && (
                        <Button
                            variant="outline"
                            size="md"
                            icon={viewMode === 'discarded' ? ArrowLeft : Archive}
                            onClick={() => { setViewMode(viewMode === 'discarded' ? 'active' : 'discarded'); setOnlyPendingDiscount(false); setCurrentPage(1); }}
                        >
                            {viewMode === 'discarded' ? 'Voltar para Ativas' : 'Negociações Descartadas'}
                        </Button>
                    )}
                    {viewMode === 'active' && canExportFromModule(currentUser.role, 'negotiations') && (
                        <Button variant="outline" size="md" icon={Download} onClick={handleExport}>
                            Exportar
                        </Button>
                    )}
                    {viewMode === 'active' && onCreateNegotiation && (
                        <Button variant="primary" size="md" icon={Plus} onClick={onCreateNegotiation}>
                            Nova Negociação
                        </Button>
                    )}
                </div>
            </PageBar>

            {/* flex-1 min-h-0 dá altura definida ao NegotiationTable, que fixa
                barra de resultados e paginação e rola só a tabela.
                Os filtros entram como slot DENTRO do card da tabela; os avançados
                abrem em modal para não esmagar a lista. */}
            <div className="flex-1 min-h-0">
            <NegotiationTable
                filtersSlot={
                    <NegotiationFilters
                        searchTerm={searchTerm}
                        onSearchChange={handleSearchChange}
                        showAdvancedFilters={showAdvancedFilters}
                        onToggleAdvancedFilters={() => setShowAdvancedFilters(!showAdvancedFilters)}
                        advancedFilters={advancedFilters}
                        onAdvancedFiltersChange={handleAdvancedFiltersChange}
                        onClearFilters={handleClearFilters}
                        paymentMethodOptions={paymentMethodOptions}
                    />
                }
                negotiations={filteredNegotiations}
                customers={customers}
                currentPage={currentPage}
                itemsPerPage={itemsPerPage}
                onPageChange={setCurrentPage}
                onItemsPerPageChange={(perPage) => { setItemsPerPage(perPage); setCurrentPage(1); }}
                onViewCustomer={onViewCustomer}
                onViewPaymentLinks={viewMode === 'active' ? onViewPaymentLinks : undefined}
                onDelete={viewMode === 'active' && canDeleteOrRestore ? handleDelete : undefined}
                onRestore={viewMode === 'discarded' && canDeleteOrRestore ? handleRestore : undefined}
                onClose={viewMode === 'active' && canCloseNegotiation ? setClosingNegotiation : undefined}
                onApproveDiscount={canReviewDiscount ? (neg) => handleReviewDiscount(neg, 'approved') : undefined}
                onRejectDiscount={canReviewDiscount ? (neg) => handleReviewDiscount(neg, 'rejected') : undefined}
            />
            </div>

            <Modal
                isOpen={closingNegotiation !== null}
                onClose={() => { setClosingNegotiation(null); setCloseReason(''); }}
                title="Encerrar Negociação"
                footer={
                    <ModalFooter>
                        <Button variant="outline" onClick={() => { setClosingNegotiation(null); setCloseReason(''); }}>
                            Cancelar
                        </Button>
                        <Button variant="danger" onClick={handleConfirmClose} disabled={isClosing}>
                            {isClosing ? 'Encerrando…' : 'Encerrar Negociação'}
                        </Button>
                    </ModalFooter>
                }
            >
                <div className="space-y-4">
                    <p className="text-body-md text-text-primary">
                        A negociação{closingNegotiation ? ` #${closingNegotiation.id.slice(0, 8)}` : ''} será
                        marcada como <strong>cancelada</strong> e as parcelas que ela cobria voltam a ficar
                        disponíveis para uma nova negociação. A liderança é notificada.
                    </p>
                    <FloatingLabelTextarea
                        label="Motivo do encerramento (opcional)"
                        value={closeReason}
                        onChange={(e) => setCloseReason(e.target.value.slice(0, 500))}
                    />
                    <p className="text-caption text-text-secondary">
                        O motivo fica registrado nas observações da negociação e acompanha o aviso enviado à
                        liderança. Máximo de 500 caracteres.
                    </p>
                </div>
            </Modal>
        </PageShell>
    );
}
