'use client';

import { useState } from 'react';
import { User } from '@/types';
import { useSettings } from '@/features/settings/hooks/useSettings';
import { validateSettingsCustomForm, SettingsCustomFormErrors } from '@/features/settings/schemas/settings-schema';
import { Settings as SettingsIcon, Save, Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { FloatingLabelInput } from '@/components/ui/FloatingLabelInput';

interface SettingsProps {
    currentUser: User;
}

const PREDEFINED_KEYS = [
    { key: 'company_name', label: 'Nome da Empresa' },
    { key: 'company_cnpj', label: 'CNPJ' },
    { key: 'company_email', label: 'Email de Contato' },
    { key: 'company_phone', label: 'Telefone' },
    { key: 'max_discount_percent', label: 'Desconto Máximo (%)' },
    { key: 'default_payment_days', label: 'Prazo Padrão de Pagamento (dias)' },
    { key: 'payment_link_expiration_days', label: 'Expiração do Link de Pagamento (dias)' },
];

const HIDDEN_KEYS = ['default_commission_rate'];

export function Settings({ currentUser }: SettingsProps) {
    const { settings, isLoading, updateSetting, bulkUpdateSettings } = useSettings();
    const [localValues, setLocalValues] = useState<Record<string, string>>({});
    const [newKey, setNewKey] = useState('');
    const [newValue, setNewValue] = useState('');
    const [customFormErrors, setCustomFormErrors] = useState<SettingsCustomFormErrors>({});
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

    const handleAddCustom = async () => {
        const errors = validateSettingsCustomForm({ key: newKey, value: newValue });
        setCustomFormErrors(errors);
        if (Object.keys(errors).length > 0) return;
        await updateSetting(newKey.trim(), newValue.trim());
        setNewKey('');
        setNewValue('');
        setCustomFormErrors({});
    };

    const hasChanges = Object.keys(localValues).some(k => localValues[k] !== settings[k]);

    if (isLoading) {
        return (
            <div className="flex items-center justify-center h-64">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
            </div>
        );
    }

    const customKeys = Object.keys(settings).filter(k => !PREDEFINED_KEYS.find(p => p.key === k) && !HIDDEN_KEYS.includes(k));

    return (
        <div className="p-6 max-w-2xl mx-auto">
            <div className="flex items-center gap-3 mb-6">
                <SettingsIcon className="w-6 h-6 text-blue-600" />
                <h1 className="text-2xl font-bold text-gray-900">Configurações</h1>
            </div>

            <div className="bg-white rounded-lg border border-gray-200 p-6 space-y-5 mb-6">
                <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wide">Dados da Empresa</h2>
                {PREDEFINED_KEYS.map(({ key, label }) => (
                    <FloatingLabelInput
                        key={key}
                        label={label}
                        value={getValue(key)}
                        onChange={e => handleChange(key, e.target.value)}
                    />
                ))}
            </div>

            {customKeys.length > 0 && (
                <div className="bg-white rounded-lg border border-gray-200 p-6 space-y-5 mb-6">
                    <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wide">Configurações Personalizadas</h2>
                    {customKeys.map(key => (
                        <div key={key} className="flex gap-3 items-center">
                            <span className="text-sm text-gray-500 w-48 flex-shrink-0">{key}</span>
                            <FloatingLabelInput
                                label="Valor"
                                value={getValue(key)}
                                onChange={e => handleChange(key, e.target.value)}
                            />
                        </div>
                    ))}
                </div>
            )}

            <div className="bg-white rounded-lg border border-gray-200 p-6 mb-6">
                <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-4">Adicionar Configuração</h2>
                <div className="flex gap-3">
                    <FloatingLabelInput
                        label="Chave"
                        value={newKey}
                        onChange={e => { setNewKey(e.target.value); setCustomFormErrors(prev => ({ ...prev, key: undefined })); }}
                        error={customFormErrors.key}
                    />
                    <FloatingLabelInput
                        label="Valor"
                        value={newValue}
                        onChange={e => { setNewValue(e.target.value); setCustomFormErrors(prev => ({ ...prev, value: undefined })); }}
                        error={customFormErrors.value}
                    />
                    <Button variant="outline" onClick={handleAddCustom}>
                        <Plus className="w-4 h-4" />
                    </Button>
                </div>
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
