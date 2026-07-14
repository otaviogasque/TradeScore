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
