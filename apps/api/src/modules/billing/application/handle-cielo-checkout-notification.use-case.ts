import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ChargesRepository } from '../infra/charges.repository';
import { CieloCheckoutAdapter } from '../infra/cielo-checkout.adapter';

// A Cielo documenta explicitamente que não há verificação de assinatura/origem
// nesse POST — qualquer um que descubra a URL do webhook pode forjar um payload.
// Por isso o corpo é usado só pra saber QUAL pedido mudou (order_number/
// MerchantOrderNumber), nunca pra decidir o status em si — o status real é sempre
// buscado de volta na Cielo via CieloCheckoutAdapter.getStatus antes de aplicar
// qualquer mudança (ver cielo-checkout-http.client.ts).
//
// A Cielo suporta duas formas de notificação, com nomes de campo diferentes —
// aceita as duas: a forma clássica (x-www-form-urlencoded, order_number/
// checkout_cielo_order_number) e a alternativa em JSON (MerchantOrderNumber/Url,
// que já entrega a URL de consulta pronta).
export interface CieloCheckoutNotificationBody {
  order_number?: string;
  checkout_cielo_order_number?: string;
  MerchantOrderNumber?: string;
  Url?: string;
}

@Injectable()
export class HandleCieloCheckoutNotificationUseCase {
  private readonly logger = new Logger(HandleCieloCheckoutNotificationUseCase.name);

  constructor(
    private readonly chargesRepository: ChargesRepository,
    private readonly cieloCheckout: CieloCheckoutAdapter,
  ) {}

  async execute(body: CieloCheckoutNotificationBody) {
    const ourOrderNumber = body.order_number ?? body.MerchantOrderNumber;
    if (!ourOrderNumber) {
      this.logger.warn('Notificação do Checkout Cielo sem order_number/MerchantOrderNumber — ignorada.');
      return { handled: false };
    }

    const charge = await this.chargesRepository.findByExternalChargeId(ourOrderNumber);
    if (!charge) {
      this.logger.warn(`Notificação do Checkout Cielo para o pedido ${ourOrderNumber}, mas nenhuma Charge correspondente encontrada.`);
      return { handled: false };
    }

    const lookupKey = body.Url ?? body.checkout_cielo_order_number;
    if (!lookupKey) {
      this.logger.warn(`Notificação do Checkout Cielo para ${ourOrderNumber} sem checkout_cielo_order_number/Url — não dá pra confirmar o status real, ignorada.`);
      return { handled: false };
    }

    const status = await this.cieloCheckout.getStatus(lookupKey);
    await this.chargesRepository.applyStatusFromGateway(charge.id, status, body as unknown as Prisma.InputJsonValue);
    return { handled: true, chargeId: charge.id };
  }
}
