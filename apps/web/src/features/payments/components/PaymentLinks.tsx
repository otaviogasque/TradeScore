'use client';

import { useState, useEffect, useMemo } from 'react';
import { User, Debtor, Negotiation, PaymentLink } from '@/types';
import { getPaymentLinks, setPaymentLinks, getNegotiations, fetchPaymentLinks, fetchNegotiations, addActivityLog } from '@/utils/storage';
import { formatCurrency, formatDate } from '@/utils/formatters';
import { ArrowLeft, Copy, MessageCircle, Link as LinkIcon, CheckCircle, Clock, XCircle, ExternalLink, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/Button';

interface PaymentLinksProps {
    debtor: Debtor;
    currentUser: User;
    onBack: () => void;
}

export function PaymentLinks({ debtor, currentUser, onBack }: PaymentLinksProps) {
    const [paymentLinks, setPaymentLinksState] = useState<PaymentLink[]>([]);
    const [copiedLinkId, setCopiedLinkId] = useState<string | null>(null);
    const [copiedWhatsApp, setCopiedWhatsApp] = useState<string | null>(null);
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage, setItemsPerPage] = useState(25);

    useEffect(() => {
        Promise.all([
            fetchPaymentLinks().catch(() => null),
            fetchNegotiations().catch(() => null),
        ]).then(() => {
            const existingLinks = getPaymentLinks().filter((link: any) => link.debtorId === debtor.id);

            if (existingLinks.length > 0) {
                setPaymentLinksState(existingLinks);
                return;
            }

            // Fallback: auto-generate from locally-cached negotiation installments
            const negotiations = getNegotiations().filter((n: any) => n.debtorId === debtor.id);
            const newLinks: PaymentLink[] = [];

            negotiations.forEach((negotiation: any) => {
                if (negotiation.negotiationInstallments) {
                    negotiation.negotiationInstallments.forEach((installment: any) => {
                        const paymentMethod = installment.paymentMethod?.toLowerCase().includes('boleto') ||
                            installment.paymentMethod?.toLowerCase().includes('pix') ? 'boleto' : 'cartao';

                        const linkName = installment.numero === 0
                            ? `Pagamento à Vista - ${formatCurrency(installment.valor)}`
                            : `Parcela ${installment.numero}/${negotiation.installments} - ${formatCurrency(installment.valor)}`;

                        const mockUrl = `https://pay.tradescore.com/${paymentMethod}/${negotiation.id}-${installment.id}`;

                        const expiresAt = new Date(installment.dueDate);
                        expiresAt.setDate(expiresAt.getDate() + 30);

                        newLinks.push({
                            id: `link-${installment.id}`,
                            negotiationId: negotiation.id,
                            installmentId: installment.id,
                            debtorId: debtor.id,
                            nome: linkName,
                            valor: installment.valor,
                            status: installment.status === 'pago' ? 'pago' :
                                new Date() > expiresAt ? 'expirado' : 'pendente',
                            link: mockUrl,
                            paymentMethod: paymentMethod,
                            expiresAt: expiresAt.toISOString(),
                            createdAt: new Date().toISOString(),
                            createdBy: currentUser.id,
                        });
                    });
                }
            });

            if (newLinks.length > 0) {
                const allLinks = [...getPaymentLinks(), ...newLinks];
                setPaymentLinks(allLinks);
                setPaymentLinksState(newLinks);

                addActivityLog({
                    action: 'Gerar Links de Pagamento',
                    module: 'negociacoes',
                    entityId: debtor.id,
                    details: `${newLinks.length} links gerados para ${debtor.name}`,
                });
            }
        });
    }, [debtor.id]);

    const copyToClipboard = async (text: string): Promise<boolean> => {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            try {
                await navigator.clipboard.writeText(text);
                return true;
            } catch (err) { }
        }

        try {
            const textarea = document.createElement('textarea');
            textarea.value = text;
            textarea.style.position = 'fixed';
            textarea.style.left = '-999999px';
            textarea.style.top = '-999999px';
            textarea.style.whiteSpace = 'pre';
            document.body.appendChild(textarea);
            textarea.focus();
            textarea.select();
            const successful = document.execCommand('copy');
            document.body.removeChild(textarea);
            return successful;
        } catch (err) {
            return false;
        }
    };

    const handleCopyLink = async (link: PaymentLink) => {
        const success = await copyToClipboard(link.link);
        if (success) {
            setCopiedLinkId(link.id);
            setTimeout(() => setCopiedLinkId(null), 2000);
            addActivityLog({
                userId: currentUser.id,
                userName: currentUser.name,
                action: 'Copiar Link de Pagamento',
                module: 'negociacoes',
                entityId: link.id,
                details: `Link copiado: ${link.nome}`,
            });
        } else {
            alert('Erro ao copiar link. Por favor, selecione e copie manualmente.');
        }
    };

    const handleShareWhatsApp = async (link: PaymentLink) => {
        const installment = getNegotiations().find(n => n.id === link.negotiationId)?.negotiationInstallments?.find((i: any) => i.id === link.installmentId);
        if (!installment) return;

        const messageParts = [
            `Olá, ${debtor.name}! 👋`,
            '',
            'Segue o link para pagamento da sua negociação:',
            '',
            '📋 *Detalhes do Pagamento:*',
            link.nome,
            `💰 Valor: *${formatCurrency(link.valor)}*`,
            `📅 Vencimento: ${formatDate(installment.dueDate)}`,
            '',
            '🔗 *Link de Pagamento:*',
            link.link,
            '',
            '⚠️ *Importante:*',
            `• Este link expira em ${formatDate(link.expiresAt || '')}`,
            '• Após o pagamento, envie o comprovante para análise',
            '• Em caso de dúvidas, entre em contato conosco',
            '',
            'Obrigado! 🙏',
            '_Equipe TradeStars_'
        ];

        const newline = String.fromCharCode(10);
        const message = messageParts.join(newline);
        const success = await copyToClipboard(message);

        if (success) {
            setCopiedWhatsApp(link.id);
            setTimeout(() => setCopiedWhatsApp(null), 2000);
            addActivityLog({
                userId: currentUser.id,
                userName: currentUser.name,
                action: 'Compartilhar Link WhatsApp',
                module: 'negociacoes',
                entityId: link.id,
                details: `Link compartilhado via WhatsApp: ${link.nome}`,
            });
        } else {
            alert('Erro ao copiar mensagem. Por favor, tente novamente.');
        }
    };

    const getStatusBadge = (status: PaymentLink['status']) => {
        const badges = {
            pendente: { icon: Clock, className: 'bg-yellow-100 text-yellow-800', label: 'Pendente' },
            pago: { icon: CheckCircle, className: 'bg-green-100 text-green-800', label: 'Pago' },
            expirado: { icon: XCircle, className: 'bg-red-100 text-red-800', label: 'Expirado' },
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

    const stats = useMemo(() => {
        const total = paymentLinks.length;
        const paid = paymentLinks.filter(l => l.status === 'pago').length;
        const pending = paymentLinks.filter(l => l.status === 'pendente').length;
        const expired = paymentLinks.filter(l => l.status === 'expirado').length;
        const totalValue = paymentLinks.reduce((sum, l) => sum + l.valor, 0);
        const paidValue = paymentLinks.filter(l => l.status === 'pago').reduce((sum, l) => sum + l.valor, 0);
        return { total, paid, pending, expired, totalValue, paidValue };
    }, [paymentLinks]);

    const totalPages = Math.ceil(paymentLinks.length / itemsPerPage);
    const currentLinks = paymentLinks.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

    return (
        <div className="p-8 bg-gray-50 min-h-screen">
            {/* Header */}
            <div className="mb-6">
                <div className="flex items-center gap-3 mb-4">
                    <button onClick={onBack} className="p-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors" title="Voltar">
                        <ArrowLeft className="w-5 h-5" />
                    </button>
                    <h1 className="text-gray-900 text-[24px] font-semibold">Geração e Gerenciamento de Links de Pagamento</h1>
                </div>
                <div>
                    <p className="text-gray-600">Aluno: {debtor.name}</p>
                    <p className="text-gray-500 text-sm">Devedor ID: {debtor.id}</p>
                </div>
            </div>

            {/* Summary Cards */}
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

            {/* Payment Links Table */}
            <div className="bg-white rounded-lg shadow">
                <div className="p-6 border-b">
                    <h2 className="text-gray-900">Links de Pagamento</h2>
                    <p className="text-gray-600 text-sm mt-1">Copie os links abaixo e compartilhe com o aluno para efetuar os pagamentos</p>
                </div>

                <div className="overflow-x-auto">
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
                            {currentLinks.length === 0 ? (
                                <tr>
                                    <td colSpan={6} className="px-6 py-8 text-center text-gray-500">
                                        Nenhum link de pagamento encontrado
                                    </td>
                                </tr>
                            ) : (
                                currentLinks.map(link => {
                                    const installment = getNegotiations().find(n => n.id === link.negotiationId)?.negotiationInstallments?.find((i: any) => i.id === link.installmentId);
                                    return (
                                        <tr key={link.id} className="hover:bg-gray-50">
                                            <td className="px-6 py-4">{getStatusBadge(link.status)}</td>
                                            <td className="px-6 py-4">
                                                <p className="text-gray-900">{link.nome}</p>
                                                <p className="text-gray-500 text-xs">{link.paymentMethod === 'boleto' ? 'Boleto/PIX' : 'Cartão de Crédito'}</p>
                                            </td>
                                            <td className="px-6 py-4 text-gray-900">{formatCurrency(link.valor)}</td>
                                            <td className="px-6 py-4 text-gray-900">
                                                {installment ? formatDate(installment.dueDate) : '-'}
                                                {link.status === 'expirado' && <p className="text-red-600 text-xs">Expirado</p>}
                                            </td>
                                            <td className="px-6 py-4">
                                                <div className="flex items-center gap-2">
                                                    <code className="text-xs bg-gray-100 px-2 py-1 rounded text-gray-700 max-w-[200px] truncate">
                                                        {link.link}
                                                    </code>

                                                    <a
                                                        href={link.link}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="text-blue-600 hover:text-blue-700"
                                                        title="Abrir link"
                                                        aria-label="Abrir link externo"
                                                    >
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
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Pagination */}
                <div className="p-6 bg-gray-50 border-t">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            <p className="text-gray-600 text-sm">Mostrar</p>
                            <select value={itemsPerPage} onChange={(e) => setItemsPerPage(Number(e.target.value))} className="text-gray-600 text-sm px-2 py-1 rounded border border-gray-300">
                                <option value={10}>10</option>
                                <option value={25}>25</option>
                                <option value={50}>50</option>
                                <option value={100}>100</option>
                            </select>
                            <p className="text-gray-600 text-sm">itens por página</p>
                        </div>
                        <div className="flex items-center gap-2">
                            <button onClick={() => setCurrentPage(currentPage - 1)} disabled={currentPage === 1} className="p-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors" title="Página anterior">
                                <ChevronLeft className="w-4 h-4" />
                            </button>
                            <p className="text-gray-600 text-sm">Página {currentPage} de {totalPages}</p>
                            <button onClick={() => setCurrentPage(currentPage + 1)} disabled={currentPage === totalPages} className="p-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors" title="Próxima página">
                                <ChevronRight className="w-4 h-4" />
                            </button>
                        </div>
                    </div>
                </div>

                {/* Footer Help */}
                <div className="p-6 bg-gray-50 border-t">
                    <div className="flex items-start gap-3">
                        <div className="bg-blue-100 rounded-full p-2">
                            <LinkIcon className="w-5 h-5 text-blue-600" />
                        </div>
                        <div>
                            <p className="text-gray-900 text-sm mb-1"><strong>Como usar os links:</strong></p>
                            <ul className="text-gray-600 text-xs space-y-1 list-disc list-inside">
                                <li><strong>Copiar Link:</strong> Clique no ícone de copiar para copiar apenas o link</li>
                                <li><strong>Compartilhar WhatsApp:</strong> Clique no ícone do WhatsApp para copiar uma mensagem formatada completa</li>
                                <li><strong>Abrir Link:</strong> Clique no ícone de link externo para visualizar a página de pagamento</li>
                                <li>Os links expiram 30 dias após a data de vencimento da parcela</li>
                                <li>Links de parcelas pagas são marcados automaticamente como "Pago"</li>
                            </ul>
                        </div>
                    </div>
                </div>
            </div>

            {copiedLinkId && (
                <div className="fixed bottom-4 right-4 bg-green-600 text-white px-4 py-2 rounded-lg shadow-lg flex items-center gap-2">
                    <CheckCircle className="w-5 h-5" />
                    Link copiado para área de transferência!
                </div>
            )}

            {copiedWhatsApp && (
                <div className="fixed bottom-4 right-4 bg-green-600 text-white px-4 py-2 rounded-lg shadow-lg flex items-center gap-2">
                    <CheckCircle className="w-5 h-5" />
                    Mensagem copiada! Cole no WhatsApp para enviar.
                </div>
            )}
        </div>
    );
}