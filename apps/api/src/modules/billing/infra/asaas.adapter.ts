import { Injectable } from '@nestjs/common';
import { AsaasHttpClient } from '../../../infra/asaas/asaas-http.client';
import { CustomersRepository } from '../../customers/infra/customers.repository';
import { mapAsaasStatusToChargeStatus } from '../domain/asaas-status-mapping';
import {
  GatewayChargeInput,
  GatewayChargeResult,
  PaymentGatewayAdapter,
} from '../domain/payment-gateway.adapter';
import { ChargeStatus } from '@prisma/client';

interface AsaasPaymentResponse {
  id: string;
  status: string;
  bankSlipUrl?: string;
  invoiceUrl?: string;
  dueDate?: string;
  installment?: string;
}

interface AsaasPixQrCodeResponse {
  payload: string;
  encodedImage: string;
}

interface AsaasIdentificationFieldResponse {
  identificationField: string;
}

@Injectable()
export class AsaasAdapter implements PaymentGatewayAdapter {
  constructor(
    private readonly http: AsaasHttpClient,
    private readonly customersRepository: CustomersRepository,
  ) {}

  private async ensureGatewayCustomerId(customerId: string): Promise<string> {
    const customer = await this.customersRepository.findById(customerId);
    if (customer?.gatewayCustomerId) return customer.gatewayCustomerId;

    const created = await this.http.request<{ id: string }>('POST', '/customers', {
      name: customer?.name,
      cpfCnpj: customer?.cpfCnpj,
      email: customer?.email,
      mobilePhone: customer?.phone,
    });

    await this.customersRepository.update(customerId, { gatewayCustomerId: created.id });
    return created.id;
  }

  private async createCharge(
    input: GatewayChargeInput,
    billingType: 'PIX' | 'BOLETO' | 'CREDIT_CARD',
  ): Promise<{ response: AsaasPaymentResponse; gatewayCustomerId: string }> {
    const gatewayCustomerId = await this.ensureGatewayCustomerId(input.customer.id);

    const response = await this.http.request<AsaasPaymentResponse>('POST', '/payments', {
      customer: gatewayCustomerId,
      billingType,
      value: input.amount,
      dueDate: input.dueDate,
      description: input.description,
      externalReference: input.externalReference,
    });

    return { response, gatewayCustomerId };
  }

  async createPixCharge(input: GatewayChargeInput): Promise<GatewayChargeResult> {
    const { response } = await this.createCharge(input, 'PIX');
    const qrCode = await this.http.request<AsaasPixQrCodeResponse>(
      'GET',
      `/payments/${response.id}/pixQrCode`,
    );

    return {
      externalChargeId: response.id,
      status: mapAsaasStatusToChargeStatus(response.status),
      pixCopyPaste: qrCode.payload,
      pixQrCode: qrCode.encodedImage,
      raw: { payment: response, pixQrCode: qrCode },
    };
  }

  async createBoletoCharge(input: GatewayChargeInput): Promise<GatewayChargeResult> {
    const { response } = await this.createCharge(input, 'BOLETO');
    const identificationField = await this.http.request<AsaasIdentificationFieldResponse>(
      'GET',
      `/payments/${response.id}/identificationField`,
    );

    return {
      externalChargeId: response.id,
      status: mapAsaasStatusToChargeStatus(response.status),
      boletoUrl: response.bankSlipUrl,
      metadata: { identificationField: identificationField.identificationField },
      raw: { payment: response, identificationField },
    };
  }

  async createCardCharge(input: GatewayChargeInput): Promise<GatewayChargeResult> {
    const { response } = await this.createCharge(input, 'CREDIT_CARD');

    return {
      externalChargeId: response.id,
      status: mapAsaasStatusToChargeStatus(response.status),
      checkoutUrl: response.invoiceUrl,
      raw: response,
    };
  }

  private async mapInstallmentPayment(
    payment: AsaasPaymentResponse,
    billingType: 'BOLETO' | 'CREDIT_CARD',
  ): Promise<GatewayChargeResult> {
    if (billingType === 'BOLETO') {
      const identificationField = await this.http.request<AsaasIdentificationFieldResponse>(
        'GET',
        `/payments/${payment.id}/identificationField`,
      );
      return {
        externalChargeId: payment.id,
        status: mapAsaasStatusToChargeStatus(payment.status),
        boletoUrl: payment.bankSlipUrl,
        dueDate: payment.dueDate,
        metadata: { identificationField: identificationField.identificationField },
        raw: { payment, identificationField },
      };
    }
    return {
      externalChargeId: payment.id,
      status: mapAsaasStatusToChargeStatus(payment.status),
      checkoutUrl: payment.invoiceUrl,
      dueDate: payment.dueDate,
      raw: payment,
    };
  }

  private async createInstallmentCharges(
    input: GatewayChargeInput,
    billingType: 'BOLETO' | 'CREDIT_CARD',
    installmentCount: number,
  ): Promise<GatewayChargeResult[]> {
    const gatewayCustomerId = await this.ensureGatewayCustomerId(input.customer.id);

    const response = await this.http.request<AsaasPaymentResponse>('POST', '/payments', {
      customer: gatewayCustomerId,
      billingType,
      installmentCount,
      installmentValue: input.amount,
      dueDate: input.dueDate,
      description: input.description,
      externalReference: input.externalReference,
    });

    const planPayments = response.installment
      ? (
          await this.http.request<{ data: AsaasPaymentResponse[] }>(
            'GET',
            `/payments?installment=${response.installment}&limit=100`,
          )
        ).data
      : [response];

    return Promise.all(planPayments.map((payment) => this.mapInstallmentPayment(payment, billingType)));
  }

  async createBoletoInstallmentCharges(
    input: GatewayChargeInput,
    installmentCount: number,
  ): Promise<GatewayChargeResult[]> {
    return this.createInstallmentCharges(input, 'BOLETO', installmentCount);
  }

  async createCardInstallmentCharges(
    input: GatewayChargeInput,
    installmentCount: number,
  ): Promise<GatewayChargeResult[]> {
    return this.createInstallmentCharges(input, 'CREDIT_CARD', installmentCount);
  }

  async cancelCharge(externalChargeId: string): Promise<void> {
    await this.http.request('DELETE', `/payments/${externalChargeId}`);
  }

  async consultCharge(
    externalChargeId: string,
  ): Promise<{ status: ChargeStatus; raw: unknown }> {
    const response = await this.http.request<AsaasPaymentResponse>(
      'GET',
      `/payments/${externalChargeId}`,
    );

    return { status: mapAsaasStatusToChargeStatus(response.status), raw: response };
  }
}
