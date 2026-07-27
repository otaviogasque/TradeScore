'use client';

import { useState } from 'react';
import { User } from '@/types';
import { useSettings } from '@/features/settings/hooks/useSettings';
import { Settings as SettingsIcon, Save } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { FloatingLabelInput } from '@/components/ui/FloatingLabelInput';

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
    { key: 'default_payment_days', label: 'Prazo Padrão de Pagamento (dias)' },
];

// Usadas em deriveCustomerSummary (via resolveLateFeeConfig) para acrescentar
// multa + juros simples pro-rata/dia ao valor em aberto de parcelas OVERDUE.
// Vazio/inválido é tratado como 0 no backend, então não é obrigatório preencher.
const LATE_FEE_KEYS = [
    { key: 'late_payment_penalty_percent', label: 'Multa por Atraso (%)' },
    { key: 'late_payment_interest_rate_monthly', label: 'Juros ao Mês por Atraso (%)' },
];

const HIDDEN_KEYS = ['default_commission_rate', 'payment_link_expiration_days'];

export function Settings({ currentUser }: SettingsProps) {
    const { settings, isLoading, updateSetting, bulkUpdateSettings } = useSettings();
    const [localValues, setLocalValues] = useState<Record<string, string>>({});
    const [saving, setSaving] = useState(false);

    const getValue = (key: string) => {
        if (key in localValues) return localValues[key];
        return settings[key] ?? '';
    };

    const handleChange = (key: string, value: string) => {
        setLocalValues(prev => ({ ...prev, [key]: value }));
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
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
            </div>
        );
    }

    const customKeys = Object.keys(settings).filter(k => ![...PREDEFINED_KEYS, ...LATE_FEE_KEYS].find(p => p.key === k) && !HIDDEN_KEYS.includes(k));

    return (
        <div className="p-6 max-w-2xl mx-auto">
            <div className="flex items-center gap-3 mb-6">
                <SettingsIcon className="w-6 h-6 text-blue-600" />
                <h1 className="text-[28px] md:text-[36px] font-bold text-black">Configurações</h1>
            </div>

            <div className="bg-white rounded-lg border-2 border-gray-300 p-6 space-y-5 mb-6">
                <h2 className="text-[#808080] text-[10px] font-normal uppercase tracking-wide">Dados da Empresa</h2>
                {PREDEFINED_KEYS.map(({ key, label, help }) => (
                    <div key={key}>
                        <FloatingLabelInput
                            label={label}
                            value={getValue(key)}
                            onChange={e => handleChange(key, e.target.value)}
                        />
                        {help && <p className="text-xs text-gray-500 mt-1.5">{help}</p>}
                    </div>
                ))}
            </div>

            <div className="bg-white rounded-lg border-2 border-gray-300 p-6 space-y-5 mb-6">
                <h2 className="text-[#808080] text-[10px] font-normal uppercase tracking-wide">Multa e Juros por Atraso</h2>
                <p className="text-sm text-gray-500 -mt-3">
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
            </div>

            <div className="flex justify-end">
                <Button onClick={handleSaveAll} disabled={!hasChanges || saving}>
                    <Save className="w-4 h-4 mr-2" />
                    {saving ? 'Salvando...' : 'Salvar Alterações'}
                </Button>
            </div>
        </div>
    );
}
