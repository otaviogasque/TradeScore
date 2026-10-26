import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { timingSafeEqual } from 'crypto';
import { Prisma } from '@prisma/client';
import { ChargesRepository } from '../infra/charges.repository';
import { mapAsaasStatusToChargeStatus } from '../domain/asaas-status-mapping';
import { gatewayEnv, gatewayEnvName } from '../../../shared/utils/gateway-env';

interface AsaasWebhookEvent {
  event: string;
  payment?: {
    id: string;
    status: string;
  };
}

// Diferente do PayPal (assinatura criptográfica verificada via chamada à API), a
// Asaas autentica webhooks com um token fixo configurado no cadastro do webhook
// (Configurações > Webhooks) — ela devolve esse mesmo valor no header
// "asaas-access-token" em toda chamada. Comparação em tempo constante pra não
// vazar informação por timing.
function isValidToken(received: string | undefined): boolean {
  const expected = gatewayEnv('asaas', 'ASAAS_WEBHOOK_TOKEN');
  if (!expected) {
    throw new Error(`Asaas não configurada — defina ${gatewayEnvName('asaas', 'ASAAS_WEBHOOK_TOKEN')}.`);
  }
  if (!received) return false;

  const expectedBuffer = Buffer.from(expected);
  const receivedBuffer = Buffer.from(received);
  if (expectedBuffer.length !== receivedBuffer.length) return false;
  return timingSafeEqual(expectedBuffer, receivedBuffer);
}

// Único jeito de saber que um PIX/boleto/cartão Asaas foi pago sem depender de
// alguém clicar em "Atualizar status" manualmente. Ao contrário do PayPal (que tem
// vários tipos de evento com formatos diferentes), todo evento da Asaas carrega o
// payment inteiro com o status atual — não precisa de um switch por event_type,
// só aplica o status que veio.
@Injectable()
export class HandleAsaasWebhookUseCase {
  private readonly logger = new Logger(HandleAsaasWebhookUseCase.name);

  constructor(private readonly chargesRepository: ChargesRepository) {}

  async execute(accessToken: string | undefined, event: AsaasWebhookEvent) {
    if (!isValidToken(accessToken)) {
      throw new UnauthorizedException('Token do webhook da Asaas inválido.');
    }

    if (!event.payment?.id || !event.payment?.status) {
      this.logger.log(`Evento da Asaas ignorado (sem payment.id/status): ${event.event}`);
      return { handled: false };
    }

    const charge = await this.chargesRepository.findByExternalChargeId(event.payment.id);
    if (!charge) {
      this.logger.warn(`Webhook da Asaas para o payment ${event.payment.id}, mas nenhuma Charge correspondente encontrada.`);
      return { handled: false };
    }

    const status = mapAsaasStatusToChargeStatus(event.payment.status);
    await this.chargesRepository.applyStatusFromGateway(
      charge.id,
      status,
      event as unknown as Prisma.InputJsonValue,
    );
    return { handled: true, chargeId: charge.id };
  }
}
