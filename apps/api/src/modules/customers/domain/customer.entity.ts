import { deriveCustomerSummary } from './customer-summary';

export function toCustomerResponse(customer: any) {
  const { financialTitles, ...rest } = customer;
  return { ...rest, ...deriveCustomerSummary(financialTitles ?? []) };
}
