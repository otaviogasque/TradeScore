'use client';

import { useState, useEffect } from 'react';
import { User } from '@/types';
import { useSettings } from '@/features/settings/hooks/useSettings';
import { Settings as SettingsIcon, Save, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { FloatingLabelInput } from '@/components/ui/FloatingLabelInput';

const INTEREST_TIERS_KEY = 'late_payment_interest_tiers';

interface InterestTierForm {
    // Vazio na última linha — sem teto de dias (ver serializeTiers).
    maxDays: string;
    monthlyRate: string;
}

function serializeTiers(tiers: InterestTierForm[]): string {
    return JSON.stringify(
        tiers.map((t, i) => ({
            maxDays: i === tiers.length - 1 ? null : (parseFloat(t.maxDays) || null),
            monthlyRate: parseFloat(t.monthlyRate) || 0,
        })),
    );
}

function parseTiers(raw: string | undefined, fallbackFlatRate: string | undefined): InterestTierForm[] {
    if (raw) {
        try {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed) && parsed.length > 0) {
                return parsed.map((t: any) => ({
                    maxDays: t?.maxDays == null ? '' : String(t.maxDays),
                    monthlyRate: t?.monthlyRate != null ? String(t.monthlyRate) : '',
                }));
            }
        } catch {
            // JSON inválido — cai no fallback abaixo, igual a não ter nada configurado.
        }
    }
    // Migra a configuração antiga (taxa única) para uma faixa "sem teto" só na
    // primeira vez que a tela carrega, sem taxa configurada em faixas ainda.
    return [{ maxDays: '', monthlyRate: fallbackFlatRate ?? '' }];
}

interface SettingsProps {
    currentUser: User;
}

const PREDEFINED_KEYS: { key: string; label: string; help?: string }[] = [
    { key: 'company_name', label: 'Nome da Empresa' },
    { key: 'company_cnpj', label: 'CNPJ' },
    { key: 'company_email', label: 'Email de Contato' },
    { key: 'company_phone', label: 'Telefone' },
    {
        key: 'max_discount_percent',
        label: 'Desconto Máximo Aprovado Automaticamente (%)',
        help: 'Descontos até este percentual são aprovados automaticamente. Acima dele, a negociação exige aprovação do líder do setor de Cobrança antes de gerar cobrança. Não é o teto do desconto (que pode chegar a 100%), e sim o limite da aprovação automática.',
    },
    {
        key: 'max_proposed_amount_percent',
        label: 'Valor Proposto Máximo (% da dívida)',
        help: 'Até quanto o valor proposto numa negociação pode passar da dívida, para cobrir juros e taxas do gateway (ex.: Asaas). Vazio = 120%. Aceita de 100 a 200.',
    },
    // 'default_payment_days' saiu daqui em 14/08/2026: a chave não é lida em
    // nenhum ponto do sistema (as únicas chaves de Setting realmente consumidas
    // são max_discount_percent, late_payment_penalty_percent,
    // late_payment_interest_rate_monthly e late_payment_interest_tiers). Um campo
    // editável que não produz efeito nenhum é pior que campo ausente — o usuário
    // ajusta o prazo, salva, e nada muda em lugar nenhum. Se um prazo padrão
    // passar a ser aplicado de fato, reintroduzir aqui JUNTO com o consumo.
    // Valores já gravados continuam no banco e aparecem em "Outras Configurações".
];

// Usada em deriveCustomerSummary (via resolveLateFeeConfig) para acrescentar
// multa fixa ao valor em aberto de parcelas OVERDUE. Vazio/inválido é tratado
// como 0 no backend, então não é obrigatório preencher.
const LATE_FEE_KEYS = [
    { key: 'late_payment_penalty_percent', label: 'Multa por Atraso (%)' },
];

// late_payment_interest_rate_monthly (taxa única antiga) e
// late_payment_interest_tiers (faixas por dias em atraso) são tratadas à
// parte, num editor próprio — não entram nas listas genéricas acima.
// commission_config: editada na tela de Comissões (faixas por atraso + dupla).
const HIDDEN_KEYS = ['default_commission_rate', 'commission_config', 'payment_link_expiration_days', 'late_payment_interest_rate_monthly', INTEREST_TIERS_KEY];

export function Settings({ currentUser }: SettingsProps) {
    const { settings, isLoading, updateSetting, bulkUpdateSettings } = useSettings();
    const [localValues, setLocalValues] = useState<Record<string, string>>({});
    const [saving, setSaving] = useState(false);
    const [tiers, setTiers] = useState<InterestTierForm[]>([]);
    const [tiersInitialized, setTiersInitialized] = useState(false);

    const getValue = (key: string) => {
        if (key in localValues) return localValues[key];
        return settings[key] ?? '';
    };

    const handleChange = (key: string, value: string) => {
        setLocalValues(prev => ({ ...prev, [key]: value }));
    };

    // Migra a taxa única antiga (se existir) pra uma faixa "sem teto" só na
    // primeira carga — depois disso, `tiers` é a única fonte de verdade da UI.
    useEffect(() => {
        if (tiersInitialized || isLoading) return;
        setTiers(parseTiers(settings[INTEREST_TIERS_KEY], settings['late_payment_interest_rate_monthly']));
        setTiersInitialized(true);
    }, [isLoading, settings, tiersInitialized]);

    const updateTiers = (next: InterestTierForm[]) => {
        setTiers(next);
        handleChange(INTEREST_TIERS_KEY, serializeTiers(next));
    };

    const handleTierMaxDaysChange = (index: number, value: string) => {
        updateTiers(tiers.map((t, i) => (i === index ? { ...t, maxDays: value } : t)));
    };

    const handleTierRateChange = (index: number, value: string) => {
        updateTiers(tiers.map((t, i) => (i === index ? { ...t, monthlyRate: value } : t)));
    };

    const addTier = () => {
        // Nova faixa entra antes da última (que fica sempre "sem teto").
        updateTiers([...tiers.slice(0, -1), { maxDays: '', monthlyRate: '' }, tiers[tiers.length - 1]]);
    };

    const removeTier = (index: number) => {
        if (tiers.length <= 1) return;
        const remaining = tiers.filter((_, i) => i !== index);
        // Ao remover a última faixa, a anterior assume o papel de "sem teto" — e o
        // maxDays que ela já tinha precisa sair do estado, não só da tela. Sem isso
        // o handleSaveAll manda para o backend uma faixa sem teto COM teto de dias
        // preenchido. `addTier` já tem o cuidado simétrico de inserir antes da última.
        updateTiers(remaining.map((t, i) => (i === remaining.length - 1 ? { ...t, maxDays: '' } : t)));
    };

    const handleSaveAll = async () => {
        setSaving(true);
        try {
            const changed: Record<string, string> = {};
            for (const [key, value] of Object.entries(localValues)) {
                if (value !== settings[key]) {
                    changed[key] = value;
                }
            }
            if (Object.keys(changed).length > 0) {
                await bulkUpdateSettings(changed);
            }
            setLocalValues({});
        } finally {
            setSaving(false);
        }
    };

const hasChanges = Object.keys(localValues).some(k => localValues[k] !== settings[k]);

    if (isLoading) {
        return (
            <div className="flex items-center justify-center h-64">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-brand" />
            </div>
        );
    }

    const customKeys = Object.keys(settings).filter(k => ![...PREDEFINED_KEYS, ...LATE_FEE_KEYS].find(p => p.key === k) && !HIDDEN_KEYS.includes(k));

    return (
        <div className="p-6 max-w-2xl mx-auto">
            <div className="flex items-center gap-3 mb-6">
                <SettingsIcon className="w-6 h-6 text-brand" />
                <h1 className="text-heading-xl text-black">Configurações</h1>
            </div>

            <div className="bg-white rounded-sm border-2 border-light-400 p-6 space-y-5 mb-6">
                <h2 className="text-text-secondary text-label uppercase tracking-wide">Dados da Empresa</h2>
                {PREDEFINED_KEYS.map(({ key, label, help }) => (
                    <div key={key}>
                        <FloatingLabelInput
                            label={label}
                            value={getValue(key)}
                            onChange={e => handleChange(key, e.target.value)}
                        />
                        {help && <p className="text-caption text-text-secondary mt-1.5">{help}</p>}
                    </div>
                ))}
            </div>

            <div className="bg-white rounded-sm border-2 border-light-400 p-6 space-y-5 mb-6">
                <h2 className="text-text-secondary text-label uppercase tracking-wide">Multa e Juros por Atraso</h2>
                <p className="text-body-md text-text-secondary -mt-3">
                    Aplicados ao valor em aberto de parcelas vencidas (juros pro-rata por dia de atraso). Deixe em branco para não aplicar acréscimo.
                </p>
                {LATE_FEE_KEYS.map(({ key, label }) => (
                    <FloatingLabelInput
                        key={key}
                        label={label}
                        value={getValue(key)}
                        onChange={e => handleChange(key, e.target.value)}
                    />
                ))}

                <div>
                    <h3 className="text-body-md text-text-primary mb-1">Juros por Faixa de Tempo em Atraso</h3>
                    <p className="text-body-md text-text-secondary mb-3">
                        Cada faixa cobra sua taxa mensal só sobre os dias de atraso que caem nela — sem compor entre faixas. A última faixa não tem teto de dias.
                    </p>
                    <div className="space-y-2">
                        {tiers.map((tier, index) => {
                            const isLast = index === tiers.length - 1;
                            return (
                                <div key={index} className="flex items-center gap-2">
                                    {/* A última faixa não tem campo de dias — e a frase também não
                                        cita "dias" perto da caixa de taxa. Antes lia "Até sem limite
                                        dias em atraso: [ ]", o que fazia a caixa de % parecer o campo
                                        de dias, agravado pelo placeholder "% ao mês" cortado em w-28. */}
                                    {isLast ? (
                                        <span className="text-body-md text-text-secondary whitespace-nowrap">Acima da última faixa, cobrar:</span>
                                    ) : (
                                        <>
                                            <span className="text-body-md text-text-secondary whitespace-nowrap">Até</span>
                                            <input
                                                type="number"
                                                min="1"
                                                value={tier.maxDays}
                                                onChange={e => handleTierMaxDaysChange(index, e.target.value)}
                                                placeholder="dias"
                                                className="w-24 h-10 px-3 border-2 border-light-400 rounded-sm bg-white text-text-primary focus:outline-none focus:border-[#0066ff] transition-colors"
                                            />
                                            <span className="text-body-md text-text-secondary whitespace-nowrap">dias em atraso:</span>
                                        </>
                                    )}
                                    <input
                                        type="number"
                                        min="0"
                                        max="100"
                                        step="0.01"
                                        value={tier.monthlyRate}
                                        onChange={e => handleTierRateChange(index, e.target.value)}
                                        placeholder="0,00"
                                        className="w-24 h-10 px-3 border-2 border-light-400 rounded-sm bg-white text-text-primary focus:outline-none focus:border-[#0066ff] transition-colors"
                                    />
                                    <span className="text-body-md text-text-secondary">% ao mês</span>
                                    <button
                                        type="button"
                                        onClick={() => removeTier(index)}
                                        disabled={tiers.length <= 1}
                                        className="p-2 text-text-secondary hover:text-black hover:bg-light-200 rounded-sm transition-colors disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-text-secondary"
                                        title="Remover faixa"
                                    >
                                        <Trash2 className="w-4 h-4" />
                                    </button>
                                </div>
                            );
                        })}
                    </div>
                    <Button variant="outline" size="sm" className="mt-3" onClick={addTier}>
                        <Plus className="w-4 h-4 mr-2" />
                        Adicionar Faixa
                    </Button>
                </div>
            </div>

            {/* `customKeys` era calculado e nunca renderizado: qualquer configuração
                gravada fora das chaves previstas ficava invisível e impossível de
                editar pela tela. Agora aparece — só quando existe alguma. */}
            {customKeys.length > 0 && (
                <div className="bg-white rounded-sm border-2 border-light-400 p-6 space-y-5 mb-6">
                    <h2 className="text-text-secondary text-label uppercase tracking-wide">Outras Configurações</h2>
                    <p className="text-body-md text-text-secondary -mt-3">
                        Configurações gravadas fora dos campos acima. Altere apenas se souber o efeito de cada uma.
                    </p>
                    {customKeys.map(key => (
                        <FloatingLabelInput
                            key={key}
                            label={key}
                            value={getValue(key)}
                            onChange={e => handleChange(key, e.target.value)}
                        />
                    ))}
                </div>
            )}

            <div className="flex justify-end">
                <Button onClick={handleSaveAll} disabled={!hasChanges || saving}>
                    <Save className="w-4 h-4 mr-2" />
                    {saving ? 'Salvando...' : 'Salvar Alterações'}
                </Button>
            </div>
        </div>
    );
}
