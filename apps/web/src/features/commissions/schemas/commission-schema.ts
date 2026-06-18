export interface CommissionFilterSchema {
    startDate?: string;
    endDate?: string;
    userId?: string;
}

export interface CommissionRateSchema {
    userId: string;
    rate: number;
}

export const validateCommissionRateSchema = (data: CommissionRateSchema): string[] => {
    const errors: string[] = [];
    if (!data.userId) errors.push('Usuário é obrigatório');
    if (data.rate == null || data.rate < 0 || data.rate > 100) {
        errors.push('Taxa de comissão deve ser entre 0 e 100');
    }
    return errors;
};

export const validateCommissionFilterSchema = (data: CommissionFilterSchema): string[] => {
    const errors: string[] = [];
    if (data.startDate && isNaN(Date.parse(data.startDate))) {
        errors.push('Data de início inválida');
    }
    if (data.endDate && isNaN(Date.parse(data.endDate))) {
        errors.push('Data de fim inválida');
    }
    if (data.startDate && data.endDate && new Date(data.startDate) > new Date(data.endDate)) {
        errors.push('Data de início deve ser anterior à data de fim');
    }
    return errors;
};
