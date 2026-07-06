export interface CommissionFilterSchema {
    startDate?: string;
    endDate?: string;
    userId?: string;
}

export interface CommissionRuleSchema {
    paymentMethod: string;
    percentage: number;
}

export const validateCommissionRuleSchema = (data: CommissionRuleSchema): string[] => {
    const errors: string[] = [];
    if (!data.paymentMethod?.trim()) errors.push('Método de pagamento é obrigatório');
    if (data.percentage == null || data.percentage < 0 || data.percentage > 100) {
        errors.push('Percentual deve ser entre 0 e 100');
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
