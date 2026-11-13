import { deriveCustomerSummary } from './customer-summary';
import { LateFeeConfig, NO_LATE_FEE_CONFIG } from './late-fee-config';

export function toCustomerResponse(customer: any, lateFeeConfig: LateFeeConfig = NO_LATE_FEE_CONFIG) {
  const { financialTitles, _count, ...rest } = customer;
  return {
    ...rest,
    ...deriveCustomerSummary(financialTitles ?? [], lateFeeConfig),
    // Só as listagens contam as renegociações (RENEGOTIATION_COUNT em
    // customers.repository.ts); sem a contagem, o campo não vai na resposta.
    ...(_count?.negotiations !== undefined && { hasRenegotiation: _count.negotiations > 0 }),
  };
}
