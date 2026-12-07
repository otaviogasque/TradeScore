'use client';

import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { CheckCircle, Clock, FileText, Upload, Eye, Undo2, Receipt, CalendarClock } from 'lucide-react';
import { User } from '@/types';
import { Badge, BadgeVariant } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { formatDate } from '@/lib/utils/formatters';
import { Negotiation } from '@/features/negotiations/types/negotiation.types';
import { negotiationsService } from '@/features/negotiations/services/negotiations.service';
import { billingService } from '@/features/payments/services/billing.service';
import { auditService } from '@/features/audit/services/audit.service';
import { prepareReceiptFile, RECEIPT_ACCEPT, RECEIPT_SHRUNK_MESSAGE } from '@/features/receipts/utils/receipt-file';
import { receiptsService } from '@/features/receipts/services/receipts.service';
import { isDiscountedSettlement } from '@/features/negotiations/utils/discounted-settlement';
import { isPaypalRenegotiation } from '@/features/negotiations/utils/paypal-renegotiation';
import { hasFutureBoleto } from '@/features/negotiations/utils/renegotiation-term';
import { Charge, NegotiationChargePlanRecord } from '../types/charge.types';

/**
 * As quatro etapas da renegociação, na ordem combinada com a Cobrança:
 *
 *   1. Negociação (aprovação da liderança quando passa do limite)
 *   2. Pagamento da entrada (cobrança confirmada ou comprovante validado)
 *   3. Termo de renegociação assinado (PDF + marcação OK)
 *   4. Lançamento: boletos futuros gerados
 *
 * Os boletos que não são entrada ficam guardados (AWAITING_RELEASE) e o backend
 * gera sozinho quando a entrada é confirmada e o termo está OK. O botão "Gerar
 * boletos futuros" é a nova tentativa se algo falhou no automático.
 */

type StepState = { label: string; variant: BadgeVariant; detail?: string };

function negotiationStep(negotiation: Negotiation): StepState {
    switch (negotiation.discountApprovalStatus) {
        case 'PENDING':
            return { label: 'Aguardando aprovação', variant: 'warning', detail: 'A liderança de Cobrança precisa aprovar antes da entrada.' };
        case 'REJECTED':
            return { label: 'Recusada', variant: 'danger', detail: 'Crie uma nova negociação com outro valor ou parcelamento.' };
        case 'APPROVED':
            return { label: 'Aprovada', variant: 'success' };
        default:
            return { label: 'Dentro do limite', variant: 'success', detail: 'Não precisou de aprovação.' };
    }
}

export function RenegotiationFlowPanel({
    negotiation,
    chargePlans,
    charges,
    currentUser,
    receiptsVersion,
    onOpenReceipts,
    onChanged,
}: {
    negotiation: Negotiation;
    chargePlans: NegotiationChargePlanRecord[];
    charges: Charge[];
    currentUser: User;
    /** Muda quando o modal de comprovantes fecha — recarrega a contagem de validados. */
    receiptsVersion: number;
    onOpenReceipts: () => void;
    onChanged: () => void;
}) {
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [savingTerm, setSavingTerm] = useState(false);
    const [releasing, setReleasing] = useState(false);

    const encerrada = negotiation.status === 'cancelado' || negotiation.status === 'concluido';
    // Mesma regra de quem emite cobrança (generate_links + NegociacaoDoOperadorGuard):
    // operador só age na negociação que criou.
    const podeAgir = !encerrada && (currentUser.role !== 'operador' || negotiation.createdById === currentUser.id);

    // ── Entrada ────────────────────────────────────────────────────────────
    const entradaPlanIds = new Set(chargePlans.filter((p) => p.isDownPayment).map((p) => p.id));
    const entradaCharges = charges.filter((c) => c.negotiationChargePlanId && entradaPlanIds.has(c.negotiationChargePlanId));
    const temEntrada = entradaPlanIds.size > 0;
    const pagaPelaCobranca = temEntrada && entradaCharges.length > 0 && entradaCharges.every((c) => c.status === 'CONFIRMED');
    // Mesma regra do backend (isDownPaymentPaid): comprovante validado também
    // prova a entrada — é o caso do aluno que pagou por fora.
    // Quitação com desconto (uma parcela, sem entrada): sem termo nem boletos
    // futuros, e a etapa 2 é o próprio pagamento.
    const quitacao = isDiscountedSettlement(negotiation, chargePlans);
    const [comprovantesValidados, setComprovantesValidados] = useState(0);
    const precisaContarComprovantes = (temEntrada && !pagaPelaCobranca) || (quitacao && negotiation.status !== 'concluido');
    useEffect(() => {
        if (!precisaContarComprovantes) return;
        receiptsService
            .list({ negotiationId: negotiation.id, status: 'validado', limit: '1' })
            .then((data) => setComprovantesValidados(data.length))
            .catch(() => setComprovantesValidados(0));
    }, [negotiation.id, precisaContarComprovantes, receiptsVersion]);
    const entradaPaga = pagaPelaCobranca || (temEntrada && comprovantesValidados > 0);
    const entrada: StepState = !temEntrada
        ? { label: 'Sem entrada', variant: 'default', detail: 'Esta negociação não tem linha de entrada.' }
        : pagaPelaCobranca
            ? { label: 'Paga', variant: 'success' }
            : entradaPaga
                ? { label: 'Paga', variant: 'success', detail: 'Comprovada por comprovante validado.' }
                : { label: 'Aguardando pagamento', variant: 'warning', detail: 'Cobrança da entrada ainda não confirmada. Se o aluno pagou por fora, envie o comprovante para a liderança validar.' };

    // ── Termo ──────────────────────────────────────────────────────────────
    // Na quitação a etapa 2 é o próprio pagamento (não há entrada). Cobrança
    // confirmada no gateway conclui sozinha (backend, saldo zerado). Pagamento por
    // fora precisa de dois passos: a liderança VALIDA o comprovante e alguém com
    // `mark_adimplente` CONFIRMA a quitação (POST manual-approval). Validar não
    // conclui sozinho de propósito: o comprovante não guarda valor, e só quem
    // confirma atesta que o pagamento cobre o acordo inteiro.
    const cobrancasAtivas = charges.filter((c) => c.status !== 'CANCELLED');
    const quitacaoPaga = negotiation.status === 'concluido'
        || (cobrancasAtivas.length > 0 && cobrancasAtivas.every((c) => c.status === 'CONFIRMED'));
    const podeConfirmarQuitacao = currentUser.effectivePermissions
        ? !!currentUser.effectivePermissions.mark_adimplente
        : ['admin', 'dev', 'gestor'].includes(currentUser.role);
    const aguardandoConfirmacao = quitacao && !quitacaoPaga && !encerrada && comprovantesValidados > 0;
    const pagamento: StepState = quitacaoPaga
        ? { label: 'Pago', variant: 'success', detail: 'Pagamento da quitação confirmado.' }
        : aguardandoConfirmacao
            ? {
                label: 'Falta confirmar',
                variant: 'warning',
                detail: podeConfirmarQuitacao
                    ? 'Comprovante validado. Confirme a quitação para concluir a negociação e o aluno passar a Adimplente. Cobranças ainda em aberto serão canceladas.'
                    : 'Comprovante validado. Falta a liderança de Cobrança confirmar a quitação.',
            }
            : { label: 'Aguardando pagamento', variant: 'warning', detail: 'Pago pela cobrança: conclui sozinho quando o pagamento é confirmado. Pago por fora: envie o comprovante, a liderança valida e confirma a quitação.' };
    const termoOk = negotiation.termStatus === 'OK';
    // Renegociação só com cobranças PayPal: aluno internacional, sem CPF, sem
    // termo. A quitação tem precedência (mesma consequência, outro motivo).
    const renegociacaoPaypal = !quitacao && isPaypalRenegotiation(charges);
    // Termo só em renegociação via boleto (ver hasFutureBoleto): cartão, PIX ou
    // transferência não têm termo a assinar.
    const semBoleto = !quitacao && !renegociacaoPaypal && !hasFutureBoleto(chargePlans);
    const semTermo = quitacao || renegociacaoPaypal || semBoleto;
    const termo: StepState = quitacao
        ? { label: 'Não se aplica', variant: 'default', detail: 'Quitação com desconto: não precisa de termo de renegociação.' }
        : renegociacaoPaypal
            ? { label: 'Não se aplica', variant: 'default', detail: 'Renegociação via PayPal (aluno sem CPF): não precisa de termo de renegociação.' }
            : semBoleto
            ? { label: 'Não se aplica', variant: 'default', detail: 'Sem boletos: o termo de renegociação só é exigido em renegociação via boleto.' }
            : termoOk
            ? { label: 'OK', variant: 'success', detail: negotiation.termConfirmedAt ? `Confirmado em ${formatDate(negotiation.termConfirmedAt)}` : undefined }
            : { label: 'Pendente', variant: 'warning', detail: negotiation.hasTermFile ? 'Termo anexado, falta marcar como OK.' : 'Anexe o termo assinado e marque como OK.' };

    // ── Boletos futuros ────────────────────────────────────────────────────
    const aguardando = chargePlans.filter((p) => p.status === 'AWAITING_RELEASE');
    const boletosLancados = charges.some(
        (c) => c.method === 'BOLETO' && !(c.negotiationChargePlanId && entradaPlanIds.has(c.negotiationChargePlanId)),
    );
    const prontoParaLancar = (!temEntrada || entradaPaga) && (termoOk || semTermo);
    const boletos: StepState = aguardando.length > 0
        ? {
            label: `${aguardando.length} aguardando`,
            variant: 'warning',
            detail: prontoParaLancar
                ? 'Entrada paga e termo OK. Se os boletos não apareceram, gere agora.'
                : 'Gerados automaticamente quando a entrada for paga e o termo estiver OK.',
        }
        : quitacao
            ? { label: 'Não se aplica', variant: 'default', detail: 'Quitação em parcela única: não há boletos futuros.' }
            : boletosLancados
                ? { label: 'Lançados', variant: 'success' }
                : { label: 'Sem boletos futuros', variant: 'default' };

    const audit = (action: string, details: string) =>
        auditService.create({ action, module: 'negociações', entityId: negotiation.id, details });

    const [confirmando, setConfirmando] = useState(false);
    const handleConfirmarQuitacao = async () => {
        setConfirmando(true);
        try {
            // Mesma baixa do "Aprovar Manualmente" da tela do aluno: parcelas
            // cobertas viram pagas, título sai de "em negociação", negociação
            // concluída (ManualApprovalNegotiationUseCase).
            await negotiationsService.manualApprove(negotiation.id);
            toast.success('Quitação confirmada. A negociação foi concluída e as cobranças em aberto foram canceladas.');
            audit('Aprovação Manual', `Negociação #${negotiation.id.slice(0, 8)}: quitação confirmada com comprovante validado.`);
            onChanged();
        } catch (err) {
            toast.error(err instanceof Error && err.message ? err.message : 'Não foi possível confirmar a quitação. Tente novamente.');
        } finally {
            setConfirmando(false);
        }
    };

    const salvarTermo = async (data: Parameters<typeof negotiationsService.updateTerm>[1], sucesso: string, acao: string) => {
        setSavingTerm(true);
        try {
            await negotiationsService.updateTerm(negotiation.id, data);
            toast.success(sucesso);
            audit(acao, `Negociação #${negotiation.id.slice(0, 8)}: ${sucesso.toLowerCase()}`);
            onChanged();
        } catch (err) {
            toast.error(err instanceof Error && err.message ? err.message : 'Erro ao atualizar o termo. Tente novamente.');
        } finally {
            setSavingTerm(false);
        }
    };

    const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const original = e.target.files?.[0];
        if (fileInputRef.current) fileInputRef.current.value = '';
        if (!original) return;
        const preparado = await prepareReceiptFile(original);
        if ('error' in preparado) { toast.error(preparado.error); return; }
        const { file, shrunk } = preparado;
        if (shrunk) toast.info(RECEIPT_SHRUNK_MESSAGE);
        const fileUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result as string);
            reader.onerror = reject;
            reader.readAsDataURL(file);
        });
        await salvarTermo({ fileUrl, fileName: file.name }, 'Termo assinado anexado.', 'Anexar Termo de Renegociação');
    };

    const handleViewTerm = async () => {
        try {
            const { url, fileName } = await negotiationsService.getTermFile(negotiation.id);
            // Data URI (ambiente sem S3) não abre em aba nova no Chrome: baixa.
            const a = document.createElement('a');
            a.href = url;
            a.target = '_blank';
            a.rel = 'noopener noreferrer';
            if (url.startsWith('data:')) a.download = fileName ?? 'termo-renegociacao';
            a.click();
        } catch {
            toast.error('Erro ao abrir o termo.');
        }
    };

    const handleRelease = async () => {
        setReleasing(true);
        try {
            const { blocker, results } = await billingService.releaseDeferredBoletos(negotiation.id);
            if (blocker) {
                toast.error(blocker);
                return;
            }
            if (results.length === 0) {
                // Outra liberação (automática) pegou os boletos primeiro.
                toast.info('Nenhum boleto pendente de geração agora. A tela foi atualizada.');
                onChanged();
                return;
            }
            const falhas = results.filter((r) => r.error);
            falhas.forEach((r) => toast.error(`Falha ao gerar boleto: ${r.error}`));
            if (results.length > falhas.length) toast.success('Boletos futuros gerados.');
            audit('Gerar Boletos Futuros', `Negociação #${negotiation.id.slice(0, 8)}: ${results.length - falhas.length} boleto(s) gerado(s), ${falhas.length} com falha.`);
            onChanged();
        } catch (err) {
            toast.error(err instanceof Error && err.message ? err.message : 'Erro ao gerar os boletos futuros.');
        } finally {
            setReleasing(false);
        }
    };

    const neg = negotiationStep(negotiation);

    return (
        <section aria-label="Etapas da renegociação" className="p-6 border-b">
            <h3 className="text-text-primary mb-1">{quitacao ? 'Etapas da quitação' : 'Etapas da renegociação'}</h3>
            <p className="text-text-secondary text-body-md mb-4">
                {quitacao
                    ? 'Quitação com desconto: negociação → pagamento. A negociação é concluída quando o pagamento é confirmado, sem termo de renegociação.'
                    : renegociacaoPaypal
                        ? 'Renegociação via PayPal: aluno sem CPF, sem termo de renegociação. As cobranças seguem pelo PayPal.'
                        : semBoleto
                        ? 'Sem boletos: negociação → pagamento. Não há termo de renegociação nem boletos futuros.'
                        : 'Negociação → Pagamento da entrada → Termo de renegociação → Lançamento dos boletos futuros.'}
            </p>

            <ol className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
                <Step numero={1} titulo="Negociação" state={neg} />

                <Step numero={2} titulo={quitacao ? 'Pagamento' : 'Entrada'} state={quitacao ? pagamento : entrada}>
                    {/* Volta pós-aprovação: o comprovante da entrada se envia daqui,
                        qualquer que seja a forma de pagamento (antes só cobrança manual
                        tinha o botão). */}
                    {!encerrada && negotiation.discountApprovalStatus !== 'PENDING' && negotiation.discountApprovalStatus !== 'REJECTED' && (
                        <Button variant="outline" size="sm" icon={Receipt} onClick={onOpenReceipts}>
                            {quitacao ? 'Comprovante do pagamento' : 'Comprovante da entrada'}
                        </Button>
                    )}
                    {aguardandoConfirmacao && podeConfirmarQuitacao && (
                        <Button variant="primary" size="sm" icon={CheckCircle} disabled={confirmando} onClick={handleConfirmarQuitacao}>
                            {confirmando ? 'Confirmando…' : 'Confirmar quitação'}
                        </Button>
                    )}
                </Step>

                <Step numero={3} titulo="Termo de renegociação" state={termo}>
                    {!semTermo && (<>
                    <input ref={fileInputRef} type="file" accept={RECEIPT_ACCEPT} className="hidden" onChange={handleFile} aria-label="Arquivo do termo assinado" />
                    <div className="flex flex-wrap gap-2">
                        {podeAgir && (
                            <Button variant="outline" size="sm" icon={Upload} disabled={savingTerm} onClick={() => fileInputRef.current?.click()}>
                                {negotiation.hasTermFile ? 'Trocar arquivo' : 'Anexar termo'}
                            </Button>
                        )}
                        {negotiation.hasTermFile && (
                            <Button variant="outline" size="sm" icon={Eye} onClick={handleViewTerm}>
                                Ver termo
                            </Button>
                        )}
                        {podeAgir && !termoOk && (
                            <Button
                                variant="primary"
                                size="sm"
                                icon={CheckCircle}
                                disabled={savingTerm}
                                onClick={() => salvarTermo({ status: 'OK' }, 'Termo de renegociação marcado como OK.', 'Confirmar Termo de Renegociação')}
                            >
                                Marcar como OK
                            </Button>
                        )}
                        {podeAgir && termoOk && aguardando.length > 0 && (
                            <Button
                                variant="outline"
                                size="sm"
                                icon={Undo2}
                                disabled={savingTerm}
                                onClick={() => salvarTermo({ status: 'PENDING' }, 'Termo de renegociação voltou para pendente.', 'Reabrir Termo de Renegociação')}
                            >
                                Voltar para pendente
                            </Button>
                        )}
                    </div>
                    </>)}
                </Step>

                <Step numero={4} titulo="Boletos futuros" state={boletos}>
                    {podeAgir && aguardando.length > 0 && (
                        <Button variant="primary" size="sm" icon={CalendarClock} disabled={releasing || !prontoParaLancar} onClick={handleRelease}>
                            {releasing ? 'Gerando…' : 'Gerar boletos futuros'}
                        </Button>
                    )}
                </Step>
            </ol>
        </section>
    );
}

function Step({ numero, titulo, state, children }: { numero: number; titulo: string; state: StepState; children?: React.ReactNode }) {
    const Icon = state.variant === 'success' ? CheckCircle : state.variant === 'default' ? FileText : Clock;
    return (
        <li className="bg-light-200 rounded-sm border border-light-400 p-4 flex flex-col gap-3 min-w-0">
            <div className="flex items-center justify-between gap-2">
                <p className="text-text-primary text-body-md-semi">
                    <span className="text-text-secondary">{numero}.</span> {titulo}
                </p>
                <Badge variant={state.variant} icon={Icon}>{state.label}</Badge>
            </div>
            {state.detail && <p className="text-text-secondary text-caption">{state.detail}</p>}
            {children}
        </li>
    );
}
