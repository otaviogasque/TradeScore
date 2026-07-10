import { toInstallmentResponse } from './installment.entity';

export function toFinancialTitleResponse(title: any) {
  return {
    ...title,
    totalAmount: title.totalAmount != null ? Number(title.totalAmount) : null,
    installments: Array.isArray(title.installments)
      ? title.installments.map(toInstallmentResponse)
      : undefined,
  };
}
