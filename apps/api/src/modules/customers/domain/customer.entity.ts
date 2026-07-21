import { deriveCustomerSummary } from './customer-summary';
import { LateFeeConfig, NO_LATE_FEE_CONFIG } from './late-fee-config';

export function toCustomerResponse(customer: any, lateFeeConfig: LateFeeConfig = NO_LATE_FEE_CONFIG) {
  const { financialTitles, ...rest } = customer;
  return { ...rest, ...deriveCustomerSummary(financialTitles ?? [], lateFeeConfig) };
}
