'use client';

import { useState, useMemo, useEffect, useCallback } from 'react';
import { User, PaymentLink, Negotiation, Customer } from '@/types';
import { paymentsService } from '@/features/payments/services/payments.service';
import { negotiationsService } from '@/features/negotiations/services/negotiations.service';
import { customersService } from '@/features/customers/services/customers.service';
import { ChevronLeft, ChevronRight, Download } from 'lucide-react';
import { toast } from 'sonner';
import { formatDate, getStatusLabel } from '@/lib/utils/formatters';
import { Button } from '@/components/ui/Button';
import { MultiSelect } from '@/components/ui/MultiSelect';
import { MonthlyPaymentsTable, PaymentData } from './MonthlyPaymentsTable';
import { ReceiptsModal } from '@/features/receipts/components/ReceiptsModal';
import { PageShell, PageBar } from '@/components/layout/PageShell';
import { downloadCsv } from '@/lib/utils/csv';
import { auditService } from '@/features/audit/services/audit.service';

interface MonthlyPaymentsProps {
    currentUser: User;
    onViewCustomer?: (customerId: string) => void;
}

const MONTH_NAMES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

export function MonthlyPayments({ currentUser, onViewCustomer }: MonthlyPaymentsProps) {
    const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth());
    const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage, setItemsPerPage] = useState(25);
    const [receiptModal, setReceiptModal] = useState<{ negotiationId: string; debtorName: string } | null>(null);
    const [confirmingId, setConfirmingId] = useState<string | null>(null);
    const [paymentMethodFilter, setPaymentMethodFilter] = useState<string[]>([]);

    const [allLinks, setAllLinks] = useState<PaymentLink[]>([]);
    const [allNegotiations, setAllNegotiations] = useState<Negotiation[]>([]);
    const [allCustomers, setAllCustomers] = useState<Customer[]>([]);

    const canManage = currentUser.role === 'admin' || currentUser.role === 'gestor';

    const fetchLinks = useCallback(() => {
        paymentsService.list().then(data => setAllLinks(data)).catch(() => {});
    }, []);

    useEffect(() => {
        fetchLinks();
        negotiationsService.list().then(data => setAllNegotiations(data)).catch(() => {});
        // Só usa customer.name aqui embaixo — não precisa do financeiro
        // completo de cada cliente (ver customersService.list({light:true})).
        customersService.list({ all: true, light: true }).then(data => setAllCustomers(data)).catch(() => {});
    }, []);

    // Maps em vez de .find() dentro do loop — com a base de clientes carregada
    // inteira (ver customersService.list({all:true})), um .find() por link vira
    // uma varredura linear repetida a cada payment do mês.
    const negotiationsById = useMemo(() => new Map(allNegotiations.map(n => [n.id, n])), [allNegotiations]);
    const customersById = useMemo(() => new Map(allCustomers.map(c => [c.id, c])), [allCustomers]);

    // Opções do filtro vêm dos valores realmente usados nos links (campo livre
    // PaymentLink.paymentMethod), não da lista configurada em PaymentMethods —
    // evita oferecer formas de pagamento que nunca apareceram em nenhum link.
    const paymentMethodOptions = useMemo(() => {
        const values = new Set<string>();
        allLinks.forEach(link => { if (link.paymentMethod) values.add(link.paymentMethod); });
        return Array.from(values).sort((a, b) => a.localeCompare(b, 'pt-BR'));
    }, [allLinks]);

    const monthlyPayments = useMemo(() => {
        const payments: PaymentData[] = [];

        allLinks.forEach(link => {
            // paymentPlanInstallmentId nunca é populado hoje (sem funcionalidade de
            // plano de pagamento por trás) — o vencimento efetivo do link vem só de expiresAt.
            const dueDate = link.expiresAt;
            if (!dueDate) return;
            const paymentDate = new Date(dueDate);
            if (paymentDate.getMonth() !== selectedMonth || paymentDate.getFullYear() !== selectedYear) return;
            if (paymentMethodFilter.length > 0 && !paymentMethodFilter.includes(link.paymentMethod ?? '')) return;

            const negotiation = negotiationsById.get(link.negotiationId);
            const customer = negotiation ? customersById.get(negotiation.customerId) : undefined;

            payments.push({
                id: link.id,
                status: link.status,
                dueDate,
                customerName: customer?.name || 'Desconhecido',
                attendantName: negotiation?.createdByName || 'N/A',
                value: link.valor ?? 0,
                negotiationId: link.negotiationId,
                linkId: link.id,
                hasReceipt: false,
                customerId: negotiation?.customerId || '',
                paymentMethod: link.paymentMethod ?? null,
            });
        });

        return payments.sort((a, b) => new Date(b.dueDate).getTime() - new Date(a.dueDate).getTime());
    }, [allLinks, negotiationsById, customersById, selectedMonth, selectedYear, paymentMethodFilter]);

    const summary = useMemo(() => ({
        total: monthlyPayments.length,
        paid: monthlyPayments.filter(p => p.status === 'pago').length,
        pending: monthlyPayments.filter(p => p.status === 'pendente').length,
        expired: monthlyPayments.filter(p => p.status === 'expirado').length,
        totalValue: monthlyPayments.reduce((sum, p) => sum + p.value, 0),
        paidValue: monthlyPayments.filter(p => p.status === 'pago').reduce((sum, p) => sum + p.value, 0),
    }), [monthlyPayments]);

    const formatCurrencyBR = (value: number) =>
        value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

    const handlePreviousMonth = () => {
        if (selectedMonth === 0) { setSelectedMonth(11); setSelectedYear(selectedYear - 1); }
        else setSelectedMonth(selectedMonth - 1);
        setCurrentPage(1);
    };

    const handleNextMonth = () => {
        if (selectedMonth === 11) { setSelectedMonth(0); setSelectedYear(selectedYear + 1); }
        else setSelectedMonth(selectedMonth + 1);
        setCurrentPage(1);
    };

    const handleViewLink = (linkId: string) => {
        const link = allLinks.find(l => l.id === linkId);
        if (link) window.open(link.url, '_blank');
    };

    const handleConfirmPayment = async (payment: PaymentData) => {
        setConfirmingId(payment.id);
        try {
            // A data do pagamento é a do servidor; o comprovante tem de vir ANTES.
            await paymentsService.update(payment.linkId, { status: 'pago' });
            fetchLinks();
            toast.success('Pagamento confirmado.');
        } catch (err) {
            const mensagem = err instanceof Error ? err.message : '';
            // Desde 02/10/2026 a confirmação exige comprovante validado na
            // negociação (UpdatePaymentUseCase). A ordem antiga era a inversa —
            // marcava pago e só depois abria a janela de comprovante. Sem
            // comprovante, abre a janela já, para anexar e validar e então confirmar.
            if (/comprovante/i.test(mensagem)) {
                toast.error(mensagem);
                setReceiptModal({ negotiationId: payment.negotiationId, debtorName: payment.customerName });
                return;
            }
            // Antes era `catch {}` com o comentário "silently ignore — user can
            // retry": a linha não mudava, nenhuma mensagem aparecia, e o usuário
            // clicava de novo achando que o clique não pegou. Confirmar
            // recebimento é ação de dinheiro — a falha tem de ser visível.
            toast.error(err instanceof Error ? err.message : 'Erro ao confirmar o pagamento. Tente novamente.');
        } finally {
            setConfirmingId(null);
        }
    };

    // Exportação real do mês exibido, respeitando o filtro de forma de pagamento.
    // Antes este botão só disparava um toast "Exportar dados em desenvolvimento" —
    // um botão que anuncia estar inacabado, visível em produção.
    const handleExport = () => {
        // Nome do aluno vem da importação — ver lib/utils/csv.ts (CSV injection).
        downloadCsv(`pagamentos_${MONTH_NAMES[selectedMonth].toLowerCase()}_${selectedYear}.csv`, [
            ['Status', 'Data de Vencimento', 'Aluno', 'Atendente', 'Valor', 'Forma de Pagamento'],
            ...monthlyPayments.map(p => [
                getStatusLabel(p.status),
                formatDate(p.dueDate),
                p.customerName,
                p.attendantName,
                formatCurrencyBR(p.value),
                p.paymentMethod ?? '',
            ]),
            [],
            ['TOTAL', '', '', '', formatCurrencyBR(summary.totalValue), ''],
            ['RECEBIDO', '', '', '', formatCurrencyBR(summary.paidValue), ''],
        ], ';');
        auditService.create({ action: 'Exportar', module: 'pagamentos', details: `Exportou os pagamentos de ${MONTH_NAMES[selectedMonth]}/${selectedYear} (${monthlyPayments.length} registro(s))` });
    };

    const [touchStart, setTouchStart] = useState<number | null>(null);
    const [touchEnd, setTouchEnd] = useState<number | null>(null);
    const minSwipeDistance = 50;

    const onTouchStart = (e: React.TouchEvent) => { setTouchEnd(null); setTouchStart(e.targetTouches[0].clientX); };
    const onTouchMove = (e: React.TouchEvent) => { setTouchEnd(e.targetTouches[0].clientX); };
    const onTouchEnd = () => {
        if (!touchStart || !touchEnd) return;
        const distance = touchStart - touchEnd;
        if (distance > minSwipeDistance) handleNextMonth();
        if (distance < -minSwipeDistance) handlePreviousMonth();
    };

    return (
        <PageShell>
            <PageBar className="mb-4 md:mb-6">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                        <h1 className="text-black text-heading-xl mb-2">Pagamentos do Mês</h1>
                        <p className="text-text-secondary text-body-md md:text-body-lg">Visualize todos os pagamentos programados para o mês selecionado</p>
                    </div>
                    <Button
                        variant="outline"
                        icon={Download}
                        onClick={handleExport}
                        disabled={monthlyPayments.length === 0}
                        className="w-full md:w-auto"
                    >
                        Exportar
                    </Button>
                </div>
            </PageBar>

            {/* Month Selector */}
            <PageBar className="bg-white rounded-sm border-2 border-light-400 p-4 md:p-6 mb-6">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1 md:gap-2 flex-1 justify-center overflow-hidden">
                        <button
                            onClick={handlePreviousMonth}
                            className="p-1.5 md:p-2 hover:bg-light-200 rounded-sm transition-colors flex-shrink-0"
                            title="Mês anterior"
                        >
                            <ChevronLeft className="w-4 h-4 md:w-5 md:h-5 text-text-secondary" />
                        </button>

                        <div
                            className="flex items-center gap-1 md:gap-2 overflow-x-auto px-2 md:px-4 flex-1 justify-center scrollbar-hide"
                            onTouchStart={onTouchStart}
                            onTouchMove={onTouchMove}
                            onTouchEnd={onTouchEnd}
                        >
                            {Array.from({ length: 5 }, (_, i) => {
                                const offset = i - 2;
                                let month = selectedMonth + offset;
                                let year = selectedYear;
                                while (month < 0) { month += 12; year -= 1; }
                                while (month > 11) { month -= 12; year += 1; }
                                const isSelected = offset === 0;
                                const hiddenOnMobile = Math.abs(offset) > 1;
                                return (
                                    <button
                                        key={i}
                                        onClick={() => { setSelectedMonth(month); setSelectedYear(year); setCurrentPage(1); }}
                                        className={`px-3 py-2 md:px-6 md:py-3 rounded-sm transition-all whitespace-nowrap flex-shrink-0 ${hiddenOnMobile ? 'hidden md:block' : ''} ${isSelected ? 'text-brand text-body-md-bold' : 'text-text-secondary hover:text-text-primary'}`}
                                    >
                                        <span className="hidden sm:inline">{MONTH_NAMES[month]} {year}</span>
                                        <span className="sm:hidden">{MONTH_NAMES[month].slice(0, 3)} {year}</span>
                                    </button>
                                );
                            })}
                        </div>

                        <button
                            onClick={handleNextMonth}
                            className="p-1.5 md:p-2 hover:bg-light-200 rounded-sm transition-colors flex-shrink-0"
                            title="Próximo mês"
                        >
                            <ChevronRight className="w-4 h-4 md:w-5 md:h-5 text-text-secondary" />
                        </button>
                    </div>
                </div>
            </PageBar>

            {/* Summary Cards — vêm ANTES do filtro: são o panorama do mês, leitura
                de cima para baixo. O filtro desceu para dentro do card da tabela,
                junto do que ele filtra. */}
            <PageBar className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-6 mb-4 md:mb-6">
                <div className="bg-white rounded-sm border-2 border-light-400 p-4 md:p-6">
                    <p className="text-text-secondary text-caption md:text-body-md mb-1">Total de Pagamentos</p>
                    <p className="text-text-primary text-title-lg md:text-title-lg">{summary.total}</p>
                </div>
                <div className="bg-white rounded-sm border-2 border-light-400 p-4 md:p-6">
                    <p className="text-text-secondary text-caption md:text-body-md mb-1">Pagos</p>
                    <p className="text-status-green text-title-lg md:text-title-lg">{summary.paid}</p>
                </div>
                <div className="bg-white rounded-sm border-2 border-light-400 p-4 md:p-6">
                    <p className="text-text-secondary text-caption md:text-body-md mb-1">Pendentes</p>
                    <p className="text-status-orange text-title-lg md:text-title-lg">{summary.pending}</p>
                </div>
                <div className="bg-white rounded-sm border-2 border-light-400 p-4 md:p-6">
                    <p className="text-text-secondary text-caption md:text-body-md mb-1">Valor Total</p>
                    <p className="text-brand text-title-lg md:text-title-lg">{formatCurrencyBR(summary.totalValue)}</p>
                    <p className="text-status-green text-caption mt-1">Recebido: {formatCurrencyBR(summary.paidValue)}</p>
                </div>
            </PageBar>

            <div className="flex-1 min-h-0">
            <MonthlyPaymentsTable
                filtersSlot={
                    <div className="p-4">
                        <div className="max-w-sm">
                            <MultiSelect
                                label="Forma de Pagamento"
                                options={paymentMethodOptions}
                                selectedValues={paymentMethodFilter}
                                onChange={(values) => { setPaymentMethodFilter(values); setCurrentPage(1); }}
                                placeholder="Todas as formas de pagamento"
                            />
                        </div>
                    </div>
                }
                payments={monthlyPayments}
                currentPage={currentPage}
                itemsPerPage={itemsPerPage}
                emptyStateLabel={`${MONTH_NAMES[selectedMonth]} de ${selectedYear}`}
                canManage={canManage}
                confirmingId={confirmingId}
                onPageChange={setCurrentPage}
                onItemsPerPageChange={(perPage) => { setItemsPerPage(perPage); setCurrentPage(1); }}
                onViewNegotiation={(customerId) => onViewCustomer && onViewCustomer(customerId)}
                onViewLink={handleViewLink}
                onViewReceipt={(negotiationId, customerName) => setReceiptModal({ negotiationId, debtorName: customerName })}
                onConfirmPayment={handleConfirmPayment}
            />
            </div>

            {receiptModal && currentUser && (
                <ReceiptsModal
                    negotiationId={receiptModal.negotiationId}
                    debtorName={receiptModal.debtorName}
                    currentUser={currentUser}
                    onClose={() => setReceiptModal(null)}
                />
            )}
        </PageShell>
    );
}
