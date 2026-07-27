'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import { toast } from 'sonner';
import { User, Customer, PaymentLink } from '@/types';
import { Negotiation } from '@/features/negotiations/types/negotiation.types';
import { Charge, NegotiationChargePlanRecord } from '../types/charge.types';
import { auditService } from '@/features/audit/services/audit.service';
import { billingService } from '@/features/payments/services/billing.service';
import { negotiationsService } from '@/features/negotiations/services/negotiations.service';
import { formatCurrency, formatDate } from '@/lib/utils/formatters';
import {
    ArrowLeft, Copy, MessageCircle, Link as LinkIcon, CheckCircle, Clock, XCircle,
    ExternalLink, RefreshCw, Ban, Share2, FileText, BadgeCheck,
} from 'lucide-react';
import { ChargeStatusBadge } from './ChargeStatusBadge';
import { ReceiptsModal } from '@/features/receipts/components/ReceiptsModal';

// Mesma regra do backend (domain/charge-rules.ts canCancelCharge): só não
// pode cancelar cobrança já paga, já cancelada ou já estornada.
const NON_CANCELLABLE_CHARGE_STATUSES = ['CONFIRMED', 'CANCELLED', 'REFUNDED'];

interface PaymentLinksProps {
    customer: Customer;
    currentUser: User;
    onBack: () => void;
    negotiationId?: string;
}

interface NegotiationSection {
    negotiation: Negotiation;
    links: PaymentLink[];
    charges: Charge[];
    chargePlans: NegotiationChargePlanRecord[];
}

const METHOD_LABELS: Record<string, string> = {
    PIX: 'PIX',
    BOLETO: 'Boleto',
    CREDIT_CARD: 'Cartão de Crédito',
    DEBIT_CARD: 'Cartão de Débito',
    BANK_TRANSFER: 'Transferência Bancária',
    OTHER: 'Outro',
};

function methodLabel(method: string): string {
    return METHOD_LABELS[method] ?? method;
}

// Cielo recorrente MANUAL (metadata.manual=true, ver CreateCieloRecurringChargeUseCase)
// segue a mesma regra de confirmação de gateway=MANUAL (comprovante + confirmação do
// operador), mas preserva gateway=CIELO — não pode decidir só pelo campo gateway.
function isManualConfirmable(charge: Charge): boolean {
    return charge.gateway === 'MANUAL' || Boolean(charge.metadata?.manual);
}

const NEGOTIATION_STATUS_LABELS: Record<string, string> = {
    pendente: 'Pendente',
    em_andamento: 'Em andamento',
    acordado: 'Acordado',
    cancelado: 'Cancelado',
    concluido: 'Concluído',
};

async function copyToClipboard(text: string): Promise<boolean> {
    if (navigator.clipboard && navigator.clipboard.writeText) {
        try {
            await navigator.clipboard.writeText(text);
            return true;
        } catch { /* fallthrough para o método legado abaixo */ }
    }
    try {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.style.position = 'fixed';
        textarea.style.left = '-999999px';
        textarea.style.top = '-999999px';
        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();
        const successful = document.execCommand('copy');
        document.body.removeChild(textarea);
        return successful;
    } catch {
        return false;
    }
}

export function PaymentLinks({ customer, currentUser, onBack, negotiationId }: PaymentLinksProps) {
    const [sections, setSections] = useState<NegotiationSection[]>([]);
    const [focusedNegotiationId, setFocusedNegotiationId] = useState<string | null>(negotiationId ?? null);

    useEffect(() => {
        setFocusedNegotiationId(negotiationId ?? null);
    }, [negotiationId]);

    const fetchSections = useCallback(async () => {
        let negotiations: Negotiation[];
        try {
            negotiations = await negotiationsService.list({ customerId: customer.id });
        } catch {
            // Antes isso caía num .catch(() => []) silencioso — a tela ficava
            // "vazia" sem nenhum aviso, parecendo que não havia negociações quando
            // na verdade a chamada tinha falhado (timeout, erro de rede, etc.).
            toast.error('Erro ao carregar negociações do cliente. Tente novamente.');
            setSections([]);
            return;
        }

        // Uma única requisição pra TODAS as negociações do cliente — antes disso
        // era 1 chamada por negociação (+ 1 por Payment dentro dela), o que virava
        // dezenas de requisições pra um cliente com muitas negociações (ver
        // billingService.getCustomerPaymentsOverview).
        let links: Awaited<ReturnType<typeof billingService.getCustomerPaymentsOverview>>['links'] = [];
        let charges: Awaited<ReturnType<typeof billingService.getCustomerPaymentsOverview>>['charges'] = [];
        let chargePlans: Awaited<ReturnType<typeof billingService.getCustomerPaymentsOverview>>['chargePlans'] = [];
        try {
            const overview = await billingService.getCustomerPaymentsOverview(customer.id);
            links = overview.links;
            charges = overview.charges;
            chargePlans = overview.chargePlans;
        } catch (err) {
            toast.error('Erro ao carregar cobranças do cliente. Tente novamente.');
            console.error('getCustomerPaymentsOverview falhou:', err);
        }

        setSections(negotiations.map((negotiation): NegotiationSection => ({
            negotiation,
            links: links.filter((l) => l.negotiationId === negotiation.id),
            charges: charges.filter((c) => c.negotiationId === negotiation.id),
            chargePlans: chargePlans.filter((p) => p.negotiationId === negotiation.id),
        })));
    }, [customer.id]);

    useEffect(() => { fetchSections(); }, [fetchSections]);

    const visibleSections = useMemo(
        () => (focusedNegotiationId ? sections.filter((s) => s.negotiation.id === focusedNegotiationId) : sections),
        [sections, focusedNegotiationId],
    );

    const allVisibleLinks = useMemo(() => visibleSections.flatMap((s) => s.links), [visibleSections]);
    // Charges (billing) são o modelo atual de cobrança — os PaymentLinks legados
    // praticamente não são mais gerados pelo fluxo hoje (ver payments.service.ts).
    // Sem isso, os cards de resumo abaixo ficam sempre ~zerados mesmo com
    // cobranças reais visíveis na tabela.
    const allVisibleCharges = useMemo(() => visibleSections.flatMap((s) => s.charges), [visibleSections]);

    const stats = useMemo(() => {
        const total = allVisibleLinks.length + allVisibleCharges.length;
        const paid = allVisibleLinks.filter((l) => l.status === 'pago').length
            + allVisibleCharges.filter((c) => c.status === 'CONFIRMED').length;
        const pending = allVisibleLinks.filter((l) => l.status === 'pendente').length
            + allVisibleCharges.filter((c) => c.status === 'PENDING' || c.status === 'PROCESSING').length;
        const expired = allVisibleLinks.filter((l) => l.status === 'expirado').length
            + allVisibleCharges.filter((c) => c.status === 'EXPIRED').length;
        const totalValue = allVisibleLinks.reduce((sum, l) => sum + (l.valor ?? 0), 0)
            + allVisibleCharges.reduce((sum, c) => sum + (c.amount ?? 0), 0);
        const paidValue = allVisibleLinks.filter((l) => l.status === 'pago').reduce((sum, l) => sum + (l.valor ?? 0), 0)
            + allVisibleCharges.filter((c) => c.status === 'CONFIRMED').reduce((sum, c) => sum + (c.amount ?? 0), 0);
        return { total, paid, pending, expired, totalValue, paidValue };
    }, [allVisibleLinks, allVisibleCharges]);

    const handleChargeUpdated = (negotiationIdOfSection: string, updated: Charge) => {
        setSections((prev) => prev.map((s) => (
            s.negotiation.id === negotiationIdOfSection
                ? { ...s, charges: s.charges.map((c) => (c.id === updated.id ? updated : c)) }
                : s
        )));
    };

    const focusedNegotiation = focusedNegotiationId
        ? sections.find((s) => s.negotiation.id === focusedNegotiationId)?.negotiation
        : null;

    return (
        <div className="p-8 bg-[#f5f5f5] min-h-screen">
            {/* Header */}
            <div className="mb-6">
                <div className="flex items-center gap-3 mb-4">
                    <button onClick={onBack} className="p-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors" title="Voltar">
                        <ArrowLeft className="w-5 h-5" />
                    </button>
                    <h1 className="text-black text-[24px] md:text-[36px] font-bold">
                        {focusedNegotiationId ? 'Gestão de Cobranças da Negociação' : 'Geração e Gerenciamento de Links de Pagamento'}
                    </h1>
                </div>
                <div className="flex items-center justify-between">
                    <div>
                        <p className="text-gray-600">Aluno: {customer.name}</p>
                        <p className="text-gray-500 text-sm">Cliente ID: {customer.id}</p>
                    </div>
                    {focusedNegotiationId && (
                        <button
                            onClick={() => setFocusedNegotiationId(null)}
                            className="text-[#0066ff] hover:underline text-sm"
                        >
                            Ver todas as negociações do cliente
                        </button>
                    )}
                </div>
            </div>

            {/* Summary Cards (baseados nos PaymentLinks legados, mesma métrica de hoje) */}
            <div className="grid grid-cols-4 gap-4 mb-6">
                <div className="bg-white rounded-lg border-2 border-gray-300 p-4">
                    <p className="text-[#808080] text-[10px] font-normal uppercase tracking-wide mb-1">Total de Links</p>
                    <p className="text-gray-900 text-2xl">{stats.total}</p>
                </div>
                <div className="bg-white rounded-lg border-2 border-gray-300 p-4">
                    <p className="text-[#808080] text-[10px] font-normal uppercase tracking-wide mb-1">Pagos</p>
                    <p className="text-[#00e676] text-2xl">{stats.paid}</p>
                    <p className="text-[#00e676] text-xs">{formatCurrency(stats.paidValue)}</p>
                </div>
                <div className="bg-white rounded-lg border-2 border-gray-300 p-4">
                    <p className="text-[#808080] text-[10px] font-normal uppercase tracking-wide mb-1">Pendentes</p>
                    <p className="text-[#ff9100] text-2xl">{stats.pending}</p>
                </div>
                <div className="bg-white rounded-lg border-2 border-gray-300 p-4">
                    <p className="text-[#808080] text-[10px] font-normal uppercase tracking-wide mb-1">Expirados</p>
                    <p className="text-[#ff0000] text-2xl">{stats.expired}</p>
                </div>
            </div>

            {visibleSections.length === 0 && (
                <div className="bg-white rounded-lg border-2 border-gray-300 p-8 text-center text-gray-500">
                    Nenhuma negociação encontrada para este cliente.
                </div>
            )}

            <div className="space-y-6">
                {visibleSections.map((section) => (
                    <NegotiationSectionCard
                        key={section.negotiation.id}
                        section={section}
                        customer={customer}
                        currentUser={currentUser}
                        onChargeUpdated={(charge) => handleChargeUpdated(section.negotiation.id, charge)}
                    />
                ))}
            </div>

            {focusedNegotiation === null && focusedNegotiationId && (
                <div className="bg-white rounded-lg border-2 border-gray-300 p-8 text-center text-gray-500 mt-6">
                    Negociação não encontrada.
                </div>
            )}
        </div>
    );
}

function NegotiationSectionCard({
    section,
    customer,
    currentUser,
    onChargeUpdated,
}: {
    section: NegotiationSection;
    customer: Customer;
    currentUser: User;
    onChargeUpdated: (charge: Charge) => void;
}) {
    const { negotiation, links, charges, chargePlans } = section;

    // Planos SKIPPED (método sem nenhum gateway automático nem confirmação manual
    // aplicável — config inconsistente no catálogo) ou FAILED (tentou gerar e o
    // gateway recusou) não têm nenhuma Charge pra mostrar na tabela abaixo — sem
    // isso, essas formas de pagamento configuradas na negociação ficariam
    // invisíveis, como se nunca tivessem existido. Formas "manuais" de verdade já
    // aparecem na lista de Charges normal (gateway=MANUAL, plano GENERATED).
    const invisiblePlans = chargePlans.filter((p) => p.status === 'SKIPPED' || p.status === 'FAILED');

    const [receiptsModalOpen, setReceiptsModalOpen] = useState(false);
    const [confirmingId, setConfirmingId] = useState<string | null>(null);

    const canConfirmManual = currentUser.role === 'admin' || currentUser.role === 'gestor';

    const handleConfirmManual = async (charge: Charge) => {
        if (!window.confirm('Confirmar o recebimento manual desta cobrança? Essa ação não pode ser desfeita.')) return;
        setConfirmingId(charge.id);
        try {
            const updated = await billingService.confirmManualCharge(charge.id);
            onChargeUpdated({ ...updated, negotiationId: negotiation.id });
            toast.success('Recebimento manual confirmado.');
        } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : 'Erro ao confirmar recebimento manual.';
            try { toast.error(JSON.parse(msg).message ?? msg); } catch { toast.error(msg); }
        } finally {
            setConfirmingId(null);
        }
    };

    // --- PaymentLink legado: cópia exata do comportamento/tabela atual, só escopado por seção ---
    const [copiedLinkId, setCopiedLinkId] = useState<string | null>(null);
    const [copiedWhatsApp, setCopiedWhatsApp] = useState<string | null>(null);

    const getLegacyStatusBadge = (status: PaymentLink['status']) => {
        const badges = {
            pendente: { icon: Clock, className: 'bg-[#ff9100]/10 text-[#ff9100] border border-[#ff9100]', label: 'Pendente' },
            pago: { icon: CheckCircle, className: 'bg-[#00e676]/10 text-[#00e676] border border-[#00e676]', label: 'Pago' },
            expirado: { icon: XCircle, className: 'bg-[#b2b2b2]/10 text-[#b2b2b2] border border-[#b2b2b2]', label: 'Expirado' },
            cancelado: { icon: XCircle, className: 'bg-[#ff0000]/10 text-[#ff0000] border border-[#ff0000]', label: 'Cancelado' },
        };
        const badge = badges[status];
        const Icon = badge.icon;
        return (
            <span className={`inline-flex items-center gap-1 whitespace-nowrap px-3 py-1 rounded-full text-sm font-normal ${badge.className}`}>
                <Icon className="w-3 h-3" />
                {badge.label}
            </span>
        );
    };

    const handleCopyLink = async (link: PaymentLink) => {
        const success = await copyToClipboard(link.url);
        if (success) {
            setCopiedLinkId(link.id);
            setTimeout(() => setCopiedLinkId(null), 2000);
            auditService.create({
                action: 'Copiar Link de Pagamento',
                module: 'negociações',
                entityId: link.id,
                details: `Link copiado: ${link.nome}`,
            });
        } else {
            toast.error('Erro ao copiar link. Por favor, selecione e copie manualmente.');
        }
    };

    const handleShareWhatsApp = async (link: PaymentLink) => {
        const messageParts = [
            `Olá, ${customer.name}! 👋`,
            '',
            'Segue o link para pagamento da sua negociação:',
            '',
            '📋 *Detalhes do Pagamento:*',
            link.nome,
            `💰 Valor: *${formatCurrency(link.valor)}*`,
            `📅 Vencimento: ${link.expiresAt ? formatDate(link.expiresAt) : '-'}`,
            '',
            '🔗 *Link de Pagamento:*',
            link.url,
            '',
            '⚠️ *Importante:*',
            `• Este link expira em ${formatDate(link.expiresAt || '')}`,
            '• Após o pagamento, envie o comprovante para análise',
            '• Em caso de dúvidas, entre em contato conosco',
            '',
            'Obrigado! 🙏',
            '_Equipe TradeStars_',
        ];
        const message = messageParts.join(String.fromCharCode(10));
        const success = await copyToClipboard(message);
        if (success) {
            setCopiedWhatsApp(link.id);
            setTimeout(() => setCopiedWhatsApp(null), 2000);
            auditService.create({
                action: 'Compartilhar Link WhatsApp',
                module: 'negociações',
                entityId: link.id,
                details: `Link compartilhado via WhatsApp: ${link.nome}`,
            });
        } else {
            toast.error('Erro ao copiar mensagem. Por favor, tente novamente.');
        }
    };

    // --- Charge (billing) — gerenciamento (status/copiar/atualizar/cancelar) ---
    const [refreshingId, setRefreshingId] = useState<string | null>(null);
    const [cancellingId, setCancellingId] = useState<string | null>(null);
    const [copiedChargeId, setCopiedChargeId] = useState<string | null>(null);

    // --- Link público (apps/checkout) para o cliente final concluir UMA cobrança
    // específica — um link por forma de pagamento (PIX, boleto, cartão Asaas, cartão
    // Cielo), nunca um único link geral cobrindo todas as cobranças da negociação. ---
    const [loadingLinkChargeId, setLoadingLinkChargeId] = useState<string | null>(null);
    const [copiedLinkChargeId, setCopiedLinkChargeId] = useState<string | null>(null);

    const handleCopyChargeLink = async (charge: Charge) => {
        setLoadingLinkChargeId(charge.id);
        try {
            const { url } = await billingService.getCheckoutLink(charge.id);
            const success = await copyToClipboard(url);
            if (success) {
                setCopiedLinkChargeId(charge.id);
                setTimeout(() => setCopiedLinkChargeId(null), 2000);
                toast.success('Link de pagamento copiado.');
                auditService.create({
                    action: 'Copiar Link de Pagamento Público',
                    module: 'negociações',
                    entityId: charge.id,
                    details: `Link do checkout público copiado (cobrança ${charge.method}).`,
                });
            } else {
                toast.error('Erro ao copiar o link. Tente novamente.');
            }
        } catch {
            toast.error('Erro ao gerar o link de pagamento.');
        } finally {
            setLoadingLinkChargeId(null);
        }
    };

    const handleCopyChargeText = async (chargeId: string, text: string, label: string) => {
        const success = await copyToClipboard(text);
        if (success) {
            setCopiedChargeId(chargeId);
            setTimeout(() => setCopiedChargeId(null), 2000);
        } else {
            toast.error(`Erro ao copiar ${label.toLowerCase()}.`);
        }
    };

    const handleRefreshStatus = async (charge: Charge) => {
        setRefreshingId(charge.id);
        try {
            const updated = await billingService.refreshChargeStatus(charge.id);
            onChargeUpdated({ ...updated, negotiationId: negotiation.id });
            toast.success('Status atualizado.');
        } catch {
            toast.error('Erro ao atualizar status.');
        } finally {
            setRefreshingId(null);
        }
    };

    const handleCancelCharge = async (charge: Charge) => {
        if (!window.confirm('Cancelar esta cobrança? Essa ação não pode ser desfeita.')) return;
        setCancellingId(charge.id);
        try {
            const updated = await billingService.cancelCharge(charge.id);
            onChargeUpdated({ ...updated, negotiationId: negotiation.id });
            toast.success('Cobrança cancelada.');
        } catch {
            toast.error('Erro ao cancelar cobrança.');
        } finally {
            setCancellingId(null);
        }
    };

    return (
        <div className="bg-white rounded-lg border-2 border-gray-300 overflow-hidden">
            <div className="p-6 border-b">
                <h2 className="text-gray-900">Negociação #{negotiation.id.slice(0, 8)}</h2>
                <p className="text-gray-600 text-sm mt-1">
                    {formatCurrency(negotiation.proposedAmount ?? 0)} · {NEGOTIATION_STATUS_LABELS[negotiation.status] ?? negotiation.status}
                </p>
            </div>

            {/* Tabela de PaymentLinks legados — inalterada, só escopada a esta negociação */}
            {links.length > 0 && (
                <div className="overflow-x-auto border-b">
                    <table className="w-full text-sm">
                        <thead className="bg-white border-b border-gray-200">
                            <tr>
                                <th className="px-6 py-3 text-left text-[#808080] text-[10px] font-bold uppercase tracking-wider">Status</th>
                                <th className="px-6 py-3 text-left text-[#808080] text-[10px] font-bold uppercase tracking-wider">Nome</th>
                                <th className="px-6 py-3 text-left text-[#808080] text-[10px] font-bold uppercase tracking-wider">Valor Total</th>
                                <th className="px-6 py-3 text-left text-[#808080] text-[10px] font-bold uppercase tracking-wider">Vencimento</th>
                                <th className="px-6 py-3 text-left text-[#808080] text-[10px] font-bold uppercase tracking-wider">Link</th>
                                <th className="px-6 py-3 text-center text-[#808080] text-[10px] font-bold uppercase tracking-wider">Ações</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-200">
                            {links.map((link) => (
                                <tr key={link.id} className="hover:bg-gray-50">
                                    <td className="px-6 py-4">{getLegacyStatusBadge(link.status)}</td>
                                    <td className="px-6 py-4">
                                        <p className="text-gray-900">{link.nome}</p>
                                        <p className="text-gray-500 text-xs">{link.paymentMethod === 'boleto' ? 'Boleto/PIX' : 'Cartão de Crédito'}</p>
                                    </td>
                                    <td className="px-6 py-4 text-gray-900">{formatCurrency(link.valor)}</td>
                                    <td className="px-6 py-4 text-gray-900">
                                        {link.expiresAt ? formatDate(link.expiresAt) : '-'}
                                        {link.status === 'expirado' && <p className="text-red-600 text-xs">Expirado</p>}
                                    </td>
                                    <td className="px-6 py-4">
                                        <div className="flex items-center gap-2">
                                            <code className="text-xs bg-gray-100 px-2 py-1 rounded text-gray-700 max-w-[200px] truncate">{link.url}</code>
                                            <a href={link.url} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:text-blue-700" title="Abrir link" aria-label="Abrir link externo">
                                                <ExternalLink className="w-4 h-4" />
                                            </a>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4">
                                        <div className="flex items-center justify-center gap-2">
                                            <button onClick={() => handleCopyLink(link)} className="p-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors" title="Copiar link">
                                                {copiedLinkId === link.id ? <CheckCircle className="w-4 h-4 text-green-600" /> : <Copy className="w-4 h-4" />}
                                            </button>
                                            <button onClick={() => handleShareWhatsApp(link)} className="p-2 text-green-600 hover:bg-green-50 rounded-lg transition-colors" title="Compartilhar via WhatsApp">
                                                {copiedWhatsApp === link.id ? <CheckCircle className="w-4 h-4" /> : <MessageCircle className="w-4 h-4" />}
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            {/* Tabela de Charges (billing) — novo */}
            <div className="overflow-x-auto">
                <table className="w-full text-sm">
                    <thead className="bg-white border-b border-gray-200">
                        <tr>
                            <th className="px-6 py-3 text-left text-[#808080] text-[10px] font-bold uppercase tracking-wider">Status</th>
                            <th className="px-6 py-3 text-left text-[#808080] text-[10px] font-bold uppercase tracking-wider">Método</th>
                            <th className="px-6 py-3 text-left text-[#808080] text-[10px] font-bold uppercase tracking-wider">Gateway</th>
                            <th className="px-6 py-3 text-left text-[#808080] text-[10px] font-bold uppercase tracking-wider">Valor</th>
                            <th className="px-6 py-3 text-left text-[#808080] text-[10px] font-bold uppercase tracking-wider">Vencimento</th>
                            <th className="px-6 py-3 text-left text-[#808080] text-[10px] font-bold uppercase tracking-wider">Recorrência</th>
                            <th className="px-6 py-3 text-left text-[#808080] text-[10px] font-bold uppercase tracking-wider">Link/Checkout</th>
                            <th className="px-6 py-3 text-center text-[#808080] text-[10px] font-bold uppercase tracking-wider">Ações</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                        {charges.length === 0 && invisiblePlans.length === 0 ? (
                            <tr>
                                <td colSpan={8} className="px-6 py-8 text-center text-gray-500">Nenhuma cobrança criada para esta negociação</td>
                            </tr>
                        ) : (
                            <>
                            {invisiblePlans.map((plan) => (
                                <tr key={plan.id} className="hover:bg-gray-50">
                                    <td className="px-6 py-4">
                                        <span className={`px-3 py-1 rounded-full text-sm font-normal ${plan.status === 'FAILED' ? 'bg-[#ff0000]/10 text-[#ff0000] border border-[#ff0000]' : 'bg-[#b2b2b2]/10 text-[#b2b2b2] border border-[#b2b2b2]'}`}>
                                            {plan.status === 'FAILED' ? 'Falhou' : 'Manual'}
                                        </span>
                                    </td>
                                    <td className="px-6 py-4 text-gray-900">{methodLabel(plan.method)}</td>
                                    <td className="px-6 py-4 text-gray-400">—</td>
                                    <td className="px-6 py-4 text-gray-900">{formatCurrency(plan.totalValue)}</td>
                                    <td className="px-6 py-4 text-gray-900">{formatDate(plan.firstDueDate)}</td>
                                    <td className="px-6 py-4 text-gray-400">—</td>
                                    <td className="px-6 py-4">
                                        <span
                                            className="text-amber-600 text-xs"
                                            title={
                                                plan.status === 'FAILED'
                                                    ? 'O gateway recusou a criação desta cobrança — verifique os dados e gere novamente.'
                                                    : 'Forma de pagamento marcada como "Manual" no catálogo — nenhum link é gerado, o controle é feito fora do sistema.'
                                            }
                                        >
                                            {plan.status === 'FAILED' ? 'Falha ao gerar cobrança' : 'Cobrança manual — sem link'}
                                        </span>
                                    </td>
                                    <td className="px-6 py-4 text-center text-gray-400">—</td>
                                </tr>
                            ))}
                            {charges.map((charge) => (
                                <tr key={charge.id} className="hover:bg-gray-50">
                                    <td className="px-6 py-4"><ChargeStatusBadge status={charge.status} /></td>
                                    <td className="px-6 py-4 text-gray-900">
                                        {methodLabel(charge.method)}
                                    </td>
                                    <td className="px-6 py-4 text-gray-600">{charge.gateway}</td>
                                    <td className="px-6 py-4 text-gray-900">{formatCurrency(charge.amount)}</td>
                                    <td className="px-6 py-4 text-gray-900">{formatDate(charge.dueDate)}</td>
                                    <td className="px-6 py-4">
                                        {charge.metadata?.totalCycles ? (
                                            <span
                                                className="px-3 py-1 rounded-full text-sm font-normal bg-[#d500f9]/10 text-[#d500f9] border border-[#d500f9]"
                                                title={
                                                    charge.gateway === 'CIELO' && charge.metadata?.manual
                                                        ? 'Cobrança recorrente via Cielo (manual) — cada ciclo é cobrado pelo operador fora do sistema e confirmado aqui via comprovante validado.'
                                                        : charge.gateway === 'CIELO'
                                                        ? 'Cobrança recorrente via Cielo — cobrada automaticamente pelo cartão tokenizado no 1º ciclo.'
                                                        : 'Assinatura PayPal — cobrada automaticamente todo mês.'
                                                }
                                            >
                                                Ciclo {charge.metadata.cycleIndex ?? '?'}/{charge.metadata.totalCycles}
                                            </span>
                                        ) : (
                                            <span className="text-gray-400">—</span>
                                        )}
                                    </td>
                                    <td className="px-6 py-4">
                                        {isManualConfirmable(charge) ? (
                                            <span className="text-amber-600 text-xs" title="Cobrança manual, sem link — a confirmação depende de um comprovante validado (ver Ações)">
                                                {charge.status === 'CONFIRMED' ? 'Confirmado manualmente' : 'Aguardando comprovante'}
                                            </span>
                                        ) : (
                                        <>
                                        {charge.method === 'PIX' && (
                                            <div className="flex items-center gap-2">
                                                {charge.pixQrCode && (
                                                    // eslint-disable-next-line @next/next/no-img-element
                                                    <img src={`data:image/png;base64,${charge.pixQrCode}`} alt="QR Code PIX" className="w-10 h-10 border rounded" />
                                                )}
                                                {charge.pixCopyPaste && (
                                                    <button
                                                        onClick={() => handleCopyChargeText(charge.id, charge.pixCopyPaste!, 'código Pix')}
                                                        className="p-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                                                        title="Copiar código Pix"
                                                    >
                                                        {copiedChargeId === charge.id ? <CheckCircle className="w-4 h-4 text-green-600" /> : <Copy className="w-4 h-4" />}
                                                    </button>
                                                )}
                                            </div>
                                        )}
                                        {charge.method === 'BOLETO' && (
                                            <div className="flex items-center gap-2">
                                                {charge.boletoUrl && (
                                                    <a href={charge.boletoUrl} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:text-blue-700" title="Abrir boleto">
                                                        <ExternalLink className="w-4 h-4" />
                                                    </a>
                                                )}
                                                {charge.metadata?.identificationField && (
                                                    <button
                                                        onClick={() => handleCopyChargeText(charge.id, charge.metadata!.identificationField!, 'linha digitável')}
                                                        className="p-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                                                        title="Copiar linha digitável"
                                                    >
                                                        {copiedChargeId === charge.id ? <CheckCircle className="w-4 h-4 text-green-600" /> : <Copy className="w-4 h-4" />}
                                                    </button>
                                                )}
                                            </div>
                                        )}
                                        {(charge.method === 'CREDIT_CARD' || charge.method === 'DEBIT_CARD') && (
                                            charge.checkoutUrl ? (
                                                <div className="flex items-center gap-2">
                                                    <code className="text-xs bg-gray-100 px-2 py-1 rounded text-gray-700 max-w-[160px] truncate">{charge.checkoutUrl}</code>
                                                    <a href={charge.checkoutUrl} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:text-blue-700" title="Abrir checkout">
                                                        <ExternalLink className="w-4 h-4" />
                                                    </a>
                                                    <button
                                                        onClick={() => handleCopyChargeText(charge.id, charge.checkoutUrl!, 'link de checkout')}
                                                        className="p-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                                                        title="Copiar link"
                                                    >
                                                        {copiedChargeId === charge.id ? <CheckCircle className="w-4 h-4 text-green-600" /> : <Copy className="w-4 h-4" />}
                                                    </button>
                                                </div>
                                            ) : charge.gateway === 'CIELO' && (charge.metadata?.cycleIndex ?? 1) > 1 && (charge.status === 'PENDING' || charge.status === 'FAILED') ? (
                                                <span className="text-purple-600 text-xs" title="Ciclo recorrente — cobrado automaticamente pelo cartão tokenizado no 1º ciclo, sem link nenhum pro cliente preencher.">
                                                    Cobrança automática (ciclo {charge.metadata!.cycleIndex})
                                                </span>
                                            ) : charge.gateway === 'CIELO' && (charge.status === 'PENDING' || charge.status === 'FAILED') ? (
                                                <span className="text-amber-600 text-xs" title="Sem link próprio — use o botão de compartilhar link (nas Ações) desta cobrança; o cliente preenche o cartão por lá">
                                                    Aguardando cliente (via link de pagamento)
                                                </span>
                                            ) : <span className="text-gray-400">—</span>
                                        )}
                                        </>
                                        )}
                                    </td>
                                    <td className="px-6 py-4">
                                        <div className="flex items-center justify-center gap-2">
                                            {isManualConfirmable(charge) ? (
                                                <>
                                                    <button
                                                        onClick={() => setReceiptsModalOpen(true)}
                                                        className="p-2 text-[#0066ff] hover:bg-blue-50 rounded-lg transition-colors"
                                                        title="Enviar/ver comprovante desta negociação"
                                                    >
                                                        <FileText className="w-4 h-4" />
                                                    </button>
                                                    {charge.status === 'PENDING' && canConfirmManual && (
                                                        <button
                                                            onClick={() => handleConfirmManual(charge)}
                                                            disabled={confirmingId === charge.id}
                                                            className="p-2 text-green-600 hover:bg-green-50 rounded-lg transition-colors disabled:opacity-50"
                                                            title="Confirmar recebimento manual (exige comprovante validado)"
                                                        >
                                                            <BadgeCheck className="w-4 h-4" />
                                                        </button>
                                                    )}
                                                    <button
                                                        onClick={() => handleCancelCharge(charge)}
                                                        disabled={cancellingId === charge.id || NON_CANCELLABLE_CHARGE_STATUSES.includes(charge.status)}
                                                        className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                                                        title="Cancelar cobrança"
                                                    >
                                                        <Ban className="w-4 h-4" />
                                                    </button>
                                                </>
                                            ) : (
                                            <>
                                            <button
                                                onClick={() => handleCopyChargeLink(charge)}
                                                disabled={loadingLinkChargeId === charge.id}
                                                className="p-2 text-[#0066ff] hover:bg-blue-50 rounded-lg transition-colors disabled:opacity-50"
                                                title="Copiar link de pagamento desta cobrança"
                                            >
                                                {copiedLinkChargeId === charge.id ? <CheckCircle className="w-4 h-4 text-green-600" /> : <Share2 className="w-4 h-4" />}
                                            </button>
                                            <button
                                                onClick={() => handleRefreshStatus(charge)}
                                                disabled={refreshingId === charge.id}
                                                className="p-2 text-[#0066ff] hover:bg-blue-50 rounded-lg transition-colors disabled:opacity-50"
                                                title="Atualizar status"
                                            >
                                                <RefreshCw className={`w-4 h-4 ${refreshingId === charge.id ? 'animate-spin' : ''}`} />
                                            </button>
                                            <button
                                                onClick={() => handleCancelCharge(charge)}
                                                disabled={cancellingId === charge.id || NON_CANCELLABLE_CHARGE_STATUSES.includes(charge.status)}
                                                className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                                                title="Cancelar cobrança"
                                            >
                                                <Ban className="w-4 h-4" />
                                            </button>
                                            </>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            ))}
                            </>
                        )}
                    </tbody>
                </table>
            </div>

            {receiptsModalOpen && (
                <ReceiptsModal
                    negotiationId={negotiation.id}
                    debtorName={customer.name}
                    currentUser={currentUser}
                    onClose={() => setReceiptsModalOpen(false)}
                />
            )}

            {/* Footer Help — mesmo texto de hoje */}
            <div className="p-6 bg-gray-50 border-t">
                <div className="flex items-start gap-3">
                    <div className="bg-blue-100 rounded-full p-2">
                        <LinkIcon className="w-5 h-5 text-blue-600" />
                    </div>
                    <div>
                        <p className="text-gray-900 text-sm mb-1"><strong>Como usar:</strong></p>
                        <ul className="text-gray-600 text-xs space-y-1 list-disc list-inside">
                            <li><strong>Copiar:</strong> copia o link/código relevante para o método da cobrança</li>
                            <li><strong>Compartilhar WhatsApp:</strong> copia uma mensagem formatada completa (links legados)</li>
                            <li><strong>Ícone de compartilhar (Ações):</strong> copia o link público de pagamento dessa cobrança específica — um link por forma de pagamento, para o cliente final concluir</li>
                            <li><strong>Atualizar status:</strong> consulta o status real da cobrança no gateway</li>
                            <li><strong>Cancelar:</strong> cancela a cobrança (indisponível se já paga, cancelada ou estornada)</li>
                        </ul>
                    </div>
                </div>
            </div>
        </div>
    );
}
