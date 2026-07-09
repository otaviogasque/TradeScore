export function toInstallmentResponse(installment: any) {
  return {
    ...installment,
    amount: installment.amount != null ? Number(installment.amount) : null,
    paidAmount: installment.paidAmount != null ? Number(installment.paidAmount) : null,
  };
}
