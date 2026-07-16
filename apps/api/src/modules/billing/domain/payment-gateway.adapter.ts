import { ChargeStatus } from '@prisma/client';

export const PAYMENT_GATEWAY_ADAPTER = 'PAYMENT_GATEWAY_ADAPTER';

export interface GatewayChargeResult {
  externalChargeId: string;
  status: ChargeStatus;
  pixCopyPaste?: string;
  pixQrCode?: string;
  boletoUrl?: string;
  checkoutUrl?: string;
  // Passthrough genérico para dados extras específicos do método/gateway (ex.:
  // linha digitável do boleto) que não merecem virar campo próprio no port.
  metadata?: Record<string, unknown>;
  // Só populado pelos métodos de parcelamento — cada parcela tem seu próprio
  // vencimento definido pelo gateway. Métodos de cobrança única não precisam
  // (o use-case já conhece a data que passou).
  dueDate?: string;
  raw: unknown;
}

// Perfil genérico — nenhum campo de gateway específico (ex.: id do cliente na
// Asaas) passa por aqui. O adapter resolve/persiste esse detalhe internamente.
export interface GatewayCustomerProfile {
  id: string;
  name: string;
  cpfCnpj: string | null;
  email: string | null;
  phone: string | null;
}

export interface GatewayChargeInput {
  customer: GatewayCustomerProfile;
  amount: number;
  dueDate: string;
  externalReference: string;
  description?: string;
}

export interface PaymentGatewayAdapter {
  createPixCharge(input: GatewayChargeInput): Promise<GatewayChargeResult>;
  createCardCharge(input: GatewayChargeInput): Promise<GatewayChargeResult>;
  createBoletoCharge(input: GatewayChargeInput): Promise<GatewayChargeResult>;
  // input.amount representa o valor por parcela — quem calcula
  // totalValue/installments é o use-case, não o adapter.
  createBoletoInstallmentCharges(
    input: GatewayChargeInput,
    installmentCount: number,
  ): Promise<GatewayChargeResult[]>;
  createCardInstallmentCharges(
    input: GatewayChargeInput,
    installmentCount: number,
  ): Promise<GatewayChargeResult[]>;
  cancelCharge(externalChargeId: string): Promise<void>;
  consultCharge(
    externalChargeId: string,
  ): Promise<{ status: ChargeStatus; raw: unknown }>;
}
