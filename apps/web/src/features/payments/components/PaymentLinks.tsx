'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import { toast } from 'sonner';
import { User, Customer, PaymentLink } from '@/types';
import { Negotiation } from '@/features/negotiations/types/negotiation.types';
import { Charge } from '../types/charge.types';
import { auditService } from '@/features/audit/services/audit.service';
import { paymentsService } from '@/features/payments/services/payments.service';
import { billingService } from '@/features/payments/services/billing.service';
import { negotiationsService } from '@/features/negotiations/services/negotiations.service';
import { formatCurrency, formatDate } from '@/lib/utils/formatters';
import {
    ArrowLeft, Copy, MessageCircle, Link as LinkIcon, CheckCircle, Clock, XCircle,
    ExternalLink, RefreshCw, Ban, Share2, CreditCard,
} from 'lucide-react';
import { ChargeStatusBadge } from './ChargeStatusBadge';
import { CieloCardChargeModal } from './CieloCardChargeModal';
import { CieloCardChargeLinkModal } from './CieloCardChargeLinkModal';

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
        const negotiations: Negotiation[] = await negotiationsService.list({ customerId: customer.id }).catch(() => []);
        const built = await Promise.all(
            negotiations.map(async (negotiation): Promise<NegotiationSection> => {
                const [links, charges] = await Promise.all([
                    paymentsService.list({ negotiationId: negotiation.id }).catch(() => []),
                    billingService.listChargesForNegotiation(negotiation.id).catch(() => []),
                ]);
                return { negotiation, links, charges };
            }),
        );
        setSections(built);
    }, [customer.id]);

    useEffect(() => { fetchSections(); }, [fetchSections]);

    const visibleSections = useMemo(
        () => (focusedNegotiationId ? sections.filter((s) => s.negotiation.id === focusedNegotiationId) : sections),
        [sections, focusedNegotiationId],
    );

    const allVisibleLinks = useMemo(() => visibleSections.flatMap((s) => s.links), [visibleSections]);

    const stats = useMemo(() => {
        const total = allVisibleLinks.length;
        const paid = allVisibleLinks.filter((l) => l.status === 'pago').length;
        const pending = allVisibleLinks.filter((l) => l.status === 'pendente').length;
        const expired = allVisibleLinks.filter((l) => l.status === 'expirado').length;
        const totalValue = allVisibleLinks.reduce((sum, l) => sum + (l.valor ?? 0), 0);
        const paidValue = allVisibleLinks.filter((l) => l.status === 'pago').reduce((sum, l) => sum + (l.valor ?? 0), 0);
        return { total, paid, pending, expired, totalValue, paidValue };
    }, [allVisibleLinks]);

    const handleChargeUpdated = (negotiationIdOfSection: string, updated: Charge) => {
        setSections((prev) => prev.map((s) => (
            s.negotiation.id === negotiationIdOfSection
                ? { ...s, charges: s.charges.map((c) => (c.id === updated.id ? updated : c)) }
                : s
        )));
    };

    const handleChargeCreated = (negotiationIdOfSection: string, created: Charge) => {
        setSections((prev) => prev.map((s) => (
            s.negotiation.id === negotiationIdOfSection
                ? { ...s, charges: [...s.charges, created] }
                : s
        )));
    };

    const focusedNegotiation = focusedNegotiationId
        ? sections.find((s) => s.negotiation.id === focusedNegotiationId)?.negotiation
        : null;

    return (
        <div className="p-8 bg-gray-50 min-h-screen">
            {/* Header */}
            <div className="mb-6">
                <div className="flex items-center gap-3 mb-4">
                    <button onClick={onBack} className="p-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors" title="Voltar">
                        <ArrowLeft className="w-5 h-5" />
                    </button>
                    <h1 className="text-gray-900 text-[24px] font-semibold">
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
                <div className="bg-white rounded-lg shadow p-4">
                    <p className="text-gray-600 text-sm mb-1">Total de Links</p>
                    <p className="text-gray-900 text-2xl">{stats.total}</p>
                </div>
                <div className="bg-green-50 rounded-lg shadow p-4">
                    <p className="text-gray-600 text-sm mb-1">Pagos</p>
                    <p className="text-green-600 text-2xl">{stats.paid}</p>
                    <p className="text-green-700 text-xs">{formatCurrency(stats.paidValue)}</p>
                </div>
                <div className="bg-yellow-50 rounded-lg shadow p-4">
                    <p className="text-gray-600 text-sm mb-1">Pendentes</p>
                    <p className="text-yellow-600 text-2xl">{stats.pending}</p>
                </div>
                <div className="bg-red-50 rounded-lg shadow p-4">
                    <p className="text-gray-600 text-sm mb-1">Expirados</p>
                    <p className="text-red-600 text-2xl">{stats.expired}</p>
                </div>
            </div>

            {visibleSections.length === 0 && (
                <div className="bg-white rounded-lg shadow p-8 text-center text-gray-500">
                    Nenhuma negociação encontrada para este cliente.
                </div>
            )}

            <div className="space-y-6">
                {visibleSections.map((section) => (
                    <NegotiationSectionCard
                        key={section.negotiation.id}
                        section={section}
                        customer={customer}
                        onChargeUpdated={(charge) => handleChargeUpdated(section.negotiation.id, charge)}
                        onChargeCreated={(charge) => handleChargeCreated(section.negotiation.id, charge)}
                    />
                ))}
            </div>

            {focusedNegotiation === null && focusedNegotiationId && (
                <div className="bg-white rounded-lg shadow p-8 text-center text-gray-500 mt-6">
                    Negociação não encontrada.
                </div>
            )}
        </div>
    );
}

function NegotiationSectionCard({
    section,
    customer,
    onChargeUpdated,
    onChargeCreated,
}: {
    section: NegotiationSection;
    customer: Customer;
    onChargeUpdated: (charge: Charge) => void;
    onChargeCreated: (charge: Charge) => void;
}) {
    const { negotiation, links, charges } = section;

    // --- PaymentLink legado: cópia exata do comportamento/tabela atual, só escopado por seção ---
    const [copiedLinkId, setCopiedLinkId] = useState<string | null>(null);
    const [copiedWhatsApp, setCopiedWhatsApp] = useState<string | null>(null);

    const getLegacyStatusBadge = (status: PaymentLink['status']) => {
        const badges = {
            pendente: { icon: Clock, className: 'bg-yellow-100 text-yellow-800', label: 'Pendente' },
            pago: { icon: CheckCircle, className: 'bg-green-100 text-green-800', label: 'Pago' },
            expirado: { icon: XCircle, className: 'bg-red-100 text-red-800', label: 'Expirado' },
            cancelado: { icon: XCircle, className: 'bg-gray-100 text-gray-700', label: 'Cancelado' },
        };
        const badge = badges[status];
        const Icon = badge.icon;
        return (
            <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs ${badge.className}`}>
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
            alert('Erro ao copiar link. Por favor, selecione e copie manualmente.');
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
            alert('Erro ao copiar mensagem. Por favor, tente novamente.');
        }
    };

    // --- Charge (billing) — gerenciamento (status/copiar/atualizar/cancelar) ---
    const [refreshingId, setRefreshingId] = useState<string | null>(null);
    const [cancellingId, setCancellingId] = useState<string | null>(null);
    const [copiedChargeId, setCopiedChargeId] = useState<string | null>(null);

    // --- Link público (apps/checkout) para o cliente final concluir o pagamento ---
    const [loadingCheckoutLink, setLoadingCheckoutLink] = useState(false);
    const [checkoutLinkCopied, setCheckoutLinkCopied] = useState(false);

    // --- Cobrança de cartão via Cielo (caminho paralelo à Asaas) ---
    const [isCieloModalOpen, setIsCieloModalOpen] = useState(false);
    // Cria a cobrança sem dado de cartão — cliente preenche depois pelo link público
    const [isCieloLinkModalOpen, setIsCieloLinkModalOpen] = useState(false);

    const handleCopyCheckoutLink = async () => {
        setLoadingCheckoutLink(true);
        try {
            const { url } = await billingService.getCheckoutLink(negotiation.id);
            const success = await copyToClipboard(url);
            if (success) {
                setCheckoutLinkCopied(true);
                setTimeout(() => setCheckoutLinkCopied(false), 2000);
                toast.success('Link de pagamento copiado.');
                auditService.create({
                    action: 'Copiar Link de Pagamento Público',
                    module: 'negociações',
                    entityId: negotiation.id,
                    details: 'Link do checkout público copiado.',
                });
            } else {
                toast.error('Erro ao copiar o link. Tente novamente.');
            }
        } catch {
            toast.error('Erro ao gerar o link de pagamento.');
        } finally {
            setLoadingCheckoutLink(false);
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
        <div className="bg-white rounded-lg shadow">
            <div className="p-6 border-b flex items-center justify-between">
                <div>
                    <h2 className="text-gray-900">Negociação #{negotiation.id.slice(0, 8)}</h2>
                    <p className="text-gray-600 text-sm mt-1">
                        {formatCurrency(negotiation.proposedAmount ?? 0)} · {NEGOTIATION_STATUS_LABELS[negotiation.status] ?? negotiation.status}
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <button
                        onClick={() => setIsCieloModalOpen(true)}
                        className="flex items-center gap-2 px-3 py-2 text-sm text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
                        title="Cobrar cartão de crédito via Cielo agora (dado do cartão em mãos)"
                    >
                        <CreditCard className="w-4 h-4" />
                        Cobrar com Cielo
                    </button>
                    <button
                        onClick={() => setIsCieloLinkModalOpen(true)}
                        className="flex items-center gap-2 px-3 py-2 text-sm text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
                        title="Criar cobrança de cartão via Cielo para o cliente preencher pelo link"
                    >
                        <LinkIcon className="w-4 h-4" />
                        Cartão Cielo (via link)
                    </button>
                    <button
                        onClick={handleCopyCheckoutLink}
                        disabled={loadingCheckoutLink}
                        className="flex items-center gap-2 px-3 py-2 text-sm text-[#0066ff] border border-[#0066ff] rounded-lg hover:bg-blue-50 transition-colors disabled:opacity-50"
                        title="Copiar link para o cliente concluir o pagamento"
                    >
                        {checkoutLinkCopied ? <CheckCircle className="w-4 h-4" /> : <Share2 className="w-4 h-4" />}
                        {checkoutLinkCopied ? 'Link copiado!' : 'Copiar link de pagamento'}
                    </button>
                </div>
            </div>

            {/* Tabela de PaymentLinks legados — inalterada, só escopada a esta negociação */}
            {links.length > 0 && (
                <div className="overflow-x-auto border-b">
                    <table className="w-full text-sm">
                        <thead className="bg-gray-50 border-b border-gray-200">
                            <tr>
                                <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase">Status</th>
                                <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase">Nome</th>
                                <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase">Valor Total</th>
                                <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase">Vencimento</th>
                                <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase">Link</th>
                                <th className="px-6 py-3 text-center text-gray-700 text-xs uppercase">Ações</th>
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
                    <thead className="bg-gray-50 border-b border-gray-200">
                        <tr>
                            <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase">Status</th>
                            <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase">Método</th>
                            <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase">Gateway</th>
                            <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase">Valor</th>
                            <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase">Vencimento</th>
                            <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase">Recorrência</th>
                            <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase">Link/Checkout</th>
                            <th className="px-6 py-3 text-center text-gray-700 text-xs uppercase">Ações</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                        {charges.length === 0 ? (
                            <tr>
                                <td colSpan={8} className="px-6 py-8 text-center text-gray-500">Nenhuma cobrança criada para esta negociação</td>
                            </tr>
                        ) : (
                            charges.map((charge) => (
                                <tr key={charge.id} className="hover:bg-gray-50">
                                    <td className="px-6 py-4"><ChargeStatusBadge status={charge.status} /></td>
                                    <td className="px-6 py-4 text-gray-900">
                                        {charge.method === 'PIX' ? 'PIX' : charge.method === 'BOLETO' ? 'Boleto' : 'Cartão de Crédito'}
                                    </td>
                                    <td className="px-6 py-4 text-gray-600">{charge.gateway}</td>
                                    <td className="px-6 py-4 text-gray-900">{formatCurrency(charge.amount)}</td>
                                    <td className="px-6 py-4 text-gray-900">{formatDate(charge.dueDate)}</td>
                                    <td className="px-6 py-4 text-gray-400">—</td>
                                    <td className="px-6 py-4">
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
                                            ) : <span className="text-gray-400">—</span>
                                        )}
                                    </td>
                                    <td className="px-6 py-4">
                                        <div className="flex items-center justify-center gap-2">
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
                                        </div>
                                    </td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>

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
                            <li><strong>Atualizar status:</strong> consulta o status real da cobrança no gateway</li>
                            <li><strong>Cancelar:</strong> cancela a cobrança (indisponível se já paga, cancelada ou estornada)</li>
                        </ul>
                    </div>
                </div>
            </div>

            <CieloCardChargeModal
                isOpen={isCieloModalOpen}
                negotiationId={negotiation.id}
                onClose={() => setIsCieloModalOpen(false)}
                onCreated={(charge) => {
                    onChargeCreated(charge);
                    setIsCieloModalOpen(false);
                }}
            />

            <CieloCardChargeLinkModal
                isOpen={isCieloLinkModalOpen}
                negotiationId={negotiation.id}
                onClose={() => setIsCieloLinkModalOpen(false)}
                onCreated={(charge) => {
                    onChargeCreated(charge);
                    setIsCieloLinkModalOpen(false);
                }}
            />
        </div>
    );
}
