import { Injectable } from '@nestjs/common';
import { ChargeStatus } from '@prisma/client';
import { CieloCheckoutHttpClient } from '../../../infra/cielo/cielo-checkout-http.client';
import { mapCieloCheckoutStatusToChargeStatus } from '../domain/cielo-checkout-status-mapping';

export interface CieloCheckoutOrderInput {
  // Nosso identificador — nunca o UUID da Charge direto: OrderNumber da Cielo tem
  // limite de 20 caracteres (ver CreatePendingCieloCardChargeUseCase).
  orderNumber: string;
  amount: number;
  customer: { name: string; email: string | null };
  description?: string;
}

const ITEM_NAME_MAX_LENGTH = 128;
const SOFT_DESCRIPTOR_MAX_LENGTH = 13;

@Injectable()
export class CieloCheckoutAdapter {
  constructor(private readonly http: CieloCheckoutHttpClient) {}

  async createOrder(input: CieloCheckoutOrderInput): Promise<{ checkoutUrl: string }> {
    const itemName = (input.description || 'Pagamento').slice(0, ITEM_NAME_MAX_LENGTH);

    return this.http.createOrder({
      OrderNumber: input.orderNumber,
      SoftDescriptor: input.description?.slice(0, SOFT_DESCRIPTOR_MAX_LENGTH),
      Cart: {
        Items: [
          {
            Name: itemName,
            Description: itemName,
            // Cielo espera o valor em centavos (inteiro) — mesma conversão da API 3.0.
            UnitPrice: Math.round(input.amount * 100),
            Quantity: 1,
            Type: 'Service',
          },
        ],
      },
      // Cobrança de negociação/dívida — nunca há frete físico envolvido.
      Shipping: { Type: 'WithoutShipping' },
      Customer: {
        FullName: input.customer.name,
        Email: input.customer.email ?? undefined,
      },
    });
  }

  // Nunca chamado a partir do payload de uma notificação sem antes confirmar aqui —
  // ver HandleCieloCheckoutNotificationUseCase.
  async getStatus(checkoutCieloOrderNumberOrUrl: string): Promise<ChargeStatus> {
    const body: any = await this.http.getOrderStatus(checkoutCieloOrderNumberOrUrl);
    const status = body?.payment?.status ?? body?.Payment?.Status;
    return mapCieloCheckoutStatusToChargeStatus(String(status));
  }
}
