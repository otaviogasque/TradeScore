export const MAX_PERIOD_DAYS = 365;

export function validateReportPeriod(startDate: string, endDate: string): string[] {
  const errors: string[] = [];
  const start = new Date(startDate);
  const end = new Date(endDate);

  if (isNaN(start.getTime())) errors.push('Data de início inválida');
  if (isNaN(end.getTime())) errors.push('Data de fim inválida');
  if (errors.length) return errors;

  if (start > end) errors.push('Data de início deve ser anterior à data de fim');

  const diffDays = (end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24);
  if (diffDays > MAX_PERIOD_DAYS) {
    errors.push(`Período máximo permitido é ${MAX_PERIOD_DAYS} dias`);
  }

  return errors;
}
