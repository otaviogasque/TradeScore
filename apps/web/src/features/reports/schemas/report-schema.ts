export interface ReportPeriodSchema {
    startDate: string;
    endDate: string;
}

export const validateReportPeriodSchema = (data: ReportPeriodSchema): string[] => {
    const errors: string[] = [];
    if (!data.startDate) errors.push('Data de início é obrigatória');
    if (!data.endDate) errors.push('Data de fim é obrigatória');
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
