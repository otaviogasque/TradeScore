export interface UpsertSettingSchema {
    key: string;
    value: string;
}

export interface BulkUpsertSettingsSchema {
    settings: Record<string, string>;
}

export const SETTINGS_KEYS = [
    'commission_rate_default',
    'payment_expiration_days',
    'max_installments',
    'min_installment_value',
    'system_name',
    'support_email',
    'late_payment_penalty_percent',
    'late_payment_interest_rate_monthly',
    'late_payment_interest_tiers',
] as const;

export type SettingKey = typeof SETTINGS_KEYS[number];

export const validateUpsertSettingSchema = (data: UpsertSettingSchema): string[] => {
    const errors: string[] = [];
    if (!data.key || data.key.trim().length === 0) errors.push('Chave é obrigatória');
    if (data.value == null) errors.push('Valor é obrigatório');
    return errors;
};

export const validateBulkUpsertSettingsSchema = (data: BulkUpsertSettingsSchema): string[] => {
    const errors: string[] = [];
    if (!data.settings || typeof data.settings !== 'object') {
        errors.push('Settings deve ser um objeto chave-valor');
    }
    return errors;
};

export type SettingsCustomFormErrors = Partial<Record<'key' | 'value', string>>;

export function validateSettingsCustomForm(data: { key: string; value: string }): SettingsCustomFormErrors {
    const errors: SettingsCustomFormErrors = {};
    if (!data.key || !data.key.trim()) {
        errors.key = 'Chave é obrigatória';
    } else if (!/^[a-z0-9_]+$/.test(data.key.trim())) {
        errors.key = 'Use apenas letras minúsculas, números e underscores';
    }
    if (data.value == null || data.value.trim() === '') {
        errors.value = 'Valor é obrigatório';
    }
    return errors;
}
