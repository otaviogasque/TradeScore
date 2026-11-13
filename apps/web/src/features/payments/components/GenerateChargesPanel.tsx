'use client';

import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Plus, X, Link as LinkIcon } from 'lucide-react';
import { PaymentMethod } from '@/types';
import { Button } from '@/components/ui/Button';
import { formatCurrency } from '@/lib/utils/formatters';
import { Negotiation } from '@/features/negotiations/types/negotiation.types';
import { paymentMethodsService } from '@/features/payments/services/payment-methods.service';
import { billingService } from '@/features/payments/services/billing.service';
import { auditService } from '@/features/audit/services/audit.service';
import { validateNegotiationSimulation, NegotiationFormErrors } from '@/features/negotiations/schemas/negotiation-schema';
import { AddPaymentMethodModal } from '@/features/negotiations/components/AddPaymentMethodModal';
import { PaymentSimulationsTable } from '@/features/negotiations/components/PaymentSimulationsTable';
import { useFxRates } from '@/features/negotiations/hooks/useFxRates';
import {
    PaymentSimulation,
    buildChargePlanItems,
    createFx,
    createSimulation,
    addEntranceSimulation,
    updateSimulations,
    removeSimulation,
    ENTRANCE_MODAL_HINT,
    GenerateChargesResult,
    deferredBoletosNotice,
} from '@/features/negotiations/utils/payment-simulation';

const emCentavos = (v: number) => Math.round(v * 100);

/**
 * Gera as cobranças de uma negociação que já foi salva e ficou sem nenhuma.
 *
 * Existe porque, até 01/10/2026, a única forma de gerar cobrança era o botão da
 * tela de criar negociação, logo depois de salvar o rascunho — e o rascunho não
 * guarda as formas de pagamento. Quem salvava e saía, ou esperava a aprovação do
 * desconto (o próprio guia manda "avise a liderança e aguarde"), ficava com uma
 * negociação sem cobrança e sem caminho para criá-la.
 *
 * O valor NÃO é escolhido aqui: é o valor proposto da negociação, o mesmo sobre o
 * qual o desconto foi calculado e, se preciso, aprovado. A tela só reparte esse
 * valor entre as formas de pagamento, e o botão só libera quando a soma fecha. O
 * backend confere de novo (assertChargesMatchProposedAmount) — esta checagem é
 * para orientar, não para proteger.
 */
export function GenerateChargesPanel({
    negotiation,
    onCancel,
    onGenerated,
}: {
    negotiation: Negotiation;
    onCancel: () => void;
    onGenerated: () => void;
}) {
    const [allPaymentMethods, setAllPaymentMethods] = useState<PaymentMethod[]>([]);
    const [simulations, setSimulations] = useState<PaymentSimulation[]>([]);
    const [errors, setErrors] = useState<Record<string, NegotiationFormErrors>>({});
    const [showAddModal, setShowAddModal] = useState(false);
    // Forma que vai receber uma entrada (botão "+ Entrada" da tabela).
    const [entranceTargetId, setEntranceTargetId] = useState<string | null>(null);
    const [isGenerating, setIsGenerating] = useState(false);
    const fxRates = useFxRates();
    const fx = useMemo(() => createFx(fxRates), [fxRates]);

    useEffect(() => {
        paymentMethodsService
            .list(true)
            .then((data: PaymentMethod[]) => setAllPaymentMethods(data))
            .catch(() => toast.error('Erro ao carregar as formas de pagamento. Tente novamente.'));
    }, []);

    // A mesma forma pode entrar mais de uma vez (dois PIX separados, ou em dias
    // diferentes) — igual à Criar Negociação. Cada linha é identificada pelo
    // sim.id e vira um item de cobrança próprio; a API numera as repetições
    // idênticas (GenerateNegotiationChargesUseCase.withRepeatIndex).
    const availablePaymentMethods = allPaymentMethods;

    // Em R$ sempre: `totalValue` de cada forma é a âncora em reais, mesmo quando a
    // cobrança sai em moeda estrangeira (ver createFx).
    const alvo = negotiation.proposedAmount ?? 0;
    const distribuido = simulations.reduce((soma, s) => soma + s.totalValue, 0);
    const diferenca = emCentavos(alvo) - emCentavos(distribuido);

    const handleUpdate = (id: string, field: keyof PaymentSimulation, value: string | number | boolean) => {
        setSimulations((prev) => updateSimulations(prev, id, field, value));
        setErrors((prev) => {
            const chave = field === 'totalValue' ? 'proposedAmount' : field;
            if (!prev[id]?.[chave as keyof NegotiationFormErrors]) return prev;
            return { ...prev, [id]: { ...prev[id], [chave]: undefined } };
        });
    };

    const handleRemove = (id: string) => {
        setSimulations((prev) => removeSimulation(prev, id));
        setErrors((prev) => { const next = { ...prev }; delete next[id]; return next; });
    };

    const handleGenerate = async () => {
        if (isGenerating) return;

        const novosErros: Record<string, NegotiationFormErrors> = {};
        for (const sim of simulations) {
            const e = validateNegotiationSimulation({
                proposedAmount: sim.totalValue,
                installments: sim.installments,
                firstInstallmentDate: sim.firstInstallmentDate,
            });
            if (Object.keys(e).length > 0) novosErros[sim.id] = e;
        }
        if (Object.keys(novosErros).length > 0) { setErrors(novosErros); return; }
        setErrors({});

        const items = buildChargePlanItems(simulations, allPaymentMethods, fx);
        if (items.length === 0) {
            toast.error('Nenhuma forma de pagamento válida para gerar cobrança. Verifique as formas adicionadas.');
            return;
        }

        setIsGenerating(true);
        try {
            const results: GenerateChargesResult = await billingService.generateNegotiationCharges(negotiation.id, items);
            const falhas = results.filter((r) => r.plan?.status === 'FAILED');
            falhas.forEach((r) => {
                toast.error(`Falha ao gerar cobrança (${r.plan.method}): ${r.error ?? 'motivo não informado pelo gateway'}`);
            });
            if (falhas.length === 0) toast.success('Cobranças geradas com sucesso!');
            const aviso = deferredBoletosNotice(results);
            if (aviso) toast.info(aviso);
            auditService.create({
                action: 'Gerar Cobranças da Negociação',
                module: 'negociações',
                entityId: negotiation.id,
                details: `Cobranças geradas depois do rascunho: ${items.length} forma(s), ${formatCurrency(alvo)}`,
            });
            // Recarrega mesmo com falha parcial: o que saiu tem de aparecer na tabela.
            onGenerated();
        } catch (err) {
            // Erro que recusa o pedido inteiro (soma diferente, desconto pendente,
            // cobrança já gerada...) — a mensagem do backend já diz o que fazer.
            toast.error(err instanceof Error ? err.message : 'Erro ao gerar cobranças. Tente novamente.');
        } finally {
            setIsGenerating(false);
        }
    };

    return (
        <div className="p-6 border-b bg-light-200">
            <div className="flex items-center justify-between mb-4 gap-4">
                <div>
                    <h3 className="text-text-primary">Gerar cobranças</h3>
                    <p className="text-text-secondary text-body-md mt-1">
                        Reparta o valor da negociação entre as formas de pagamento. O rascunho não guarda as formas escolhidas na criação.
                    </p>
                </div>
                <Button
                    variant="primary"
                    icon={Plus}
                    onClick={() => setShowAddModal(true)}
                    disabled={availablePaymentMethods.length === 0}
                >
                    Adicionar Forma de Pagamento
                </Button>
            </div>

            {simulations.length > 0 ? (
                <div className="bg-white rounded-sm border border-light-400">
                    <PaymentSimulationsTable
                        simulations={simulations}
                        allPaymentMethods={allPaymentMethods}
                        errors={errors}
                        fx={fx}
                        onUpdate={handleUpdate}
                        onRemove={handleRemove}
                        entrance={{ onAdd: (id) => { setEntranceTargetId(id); setShowAddModal(true); } }}
                    />
                </div>
            ) : (
                <p className="text-text-secondary text-center py-6 bg-white rounded-sm border border-light-400">
                    Clique em &quot;Adicionar Forma de Pagamento&quot; para começar.
                </p>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mt-4">
                {/* O motivo de o botão estar desabilitado fica escrito, e não num
                    `title`: navegador não mostra hover em botão desabilitado. */}
                <p className={`text-body-md ${diferenca === 0 ? 'text-text-secondary' : 'text-status-orange'}`}>
                    Distribuído {formatCurrency(distribuido)} de {formatCurrency(alvo)}
                    {diferenca > 0 && <> — faltam <strong>{formatCurrency(diferenca / 100)}</strong></>}
                    {diferenca < 0 && <> — passou <strong>{formatCurrency(-diferenca / 100)}</strong></>}
                </p>
                <div className="flex gap-3">
                    <Button variant="outline" icon={X} onClick={onCancel} disabled={isGenerating}>
                        Cancelar
                    </Button>
                    <Button
                        variant="primary"
                        icon={LinkIcon}
                        onClick={handleGenerate}
                        disabled={isGenerating || simulations.length === 0 || diferenca !== 0}
                    >
                        {isGenerating ? 'Gerando cobranças...' : 'Gerar Links de Pagamento'}
                    </Button>
                </div>
            </div>

            <AddPaymentMethodModal
                isOpen={showAddModal}
                availablePaymentMethods={availablePaymentMethods}
                onClose={() => { setShowAddModal(false); setEntranceTargetId(null); }}
                onAdd={(pm) => {
                    setSimulations((prev) => (entranceTargetId ? addEntranceSimulation(prev, entranceTargetId, pm) : [...prev, createSimulation(pm)]));
                    setShowAddModal(false);
                    setEntranceTargetId(null);
                }}
                title={entranceTargetId ? 'Adicionar Entrada' : undefined}
                hint={entranceTargetId ? ENTRANCE_MODAL_HINT : undefined}
            />
        </div>
    );
}
