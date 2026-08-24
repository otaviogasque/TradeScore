// Espelha os limites de sanidade já aplicados no frontend
// (CustomerFinancialTitleModal/CustomerFinancialTitleEditModal) — sem isso o
// backend aceitava valor/parcelas sem teto mesmo com a UI bloqueando, bastando
// chamar a API diretamente. 100.000 × 999 ≈ 99,9 mi, dentro do Decimal(12,2).
export const MAX_INSTALLMENT_AMOUNT = 100_000;
export const MAX_INSTALLMENTS = 999;
