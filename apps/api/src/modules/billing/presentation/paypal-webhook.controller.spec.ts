import { INestApplication } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request = require('supertest');
import { PaypalWebhookController } from './paypal-webhook.controller';
import { HandlePaypalWebhookUseCase } from '../application/handle-paypal-webhook.use-case';
import { PaypalWebhooksAdapter } from '../infra/paypal-webhooks.adapter';
import { ChargesRepository } from '../infra/charges.repository';
import { PaypalHttpClient } from '../../../infra/paypal/paypal-http.client';
import { GlobalExceptionFilter } from '../../../shared/filters/global-exception.filter';

/**
 * VULN-004 refeito no nível HTTP, com o filtro global de erros no caminho: é o
 * status que o atacante vê que importa, não o que o adapter devolve.
 */
describe('POST /public/webhooks/paypal (VULN-004)', () => {
  let app: INestApplication;
  let http: { request: jest.Mock };

  beforeAll(async () => {
    process.env.PAYPAL_WEBHOOK_ID_SANDBOX = 'webhook-1';
    http = { request: jest.fn() };
    const moduleRef = await Test.createTestingModule({
      controllers: [PaypalWebhookController],
      providers: [
        HandlePaypalWebhookUseCase,
        PaypalWebhooksAdapter,
        { provide: PaypalHttpClient, useValue: http },
        { provide: ChargesRepository, useValue: {} },
        { provide: APP_FILTER, useClass: GlobalExceptionFilter },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    delete process.env.PAYPAL_WEBHOOK_ID_SANDBOX;
    await app.close();
  });

  beforeEach(() => http.request.mockReset());

  it('PoC: sem os headers PAYPAL-TRANSMISSION-* responde 401, não 500 — e não chama o PayPal', async () => {
    const res = await request(app.getHttpServer())
      .post('/public/webhooks/paypal')
      .send({ event_type: 'PAYMENT.SALE.COMPLETED' });

    expect(res.status).toBe(401);
    expect(http.request).not.toHaveBeenCalled();
  });

  it('headers presentes mas assinatura recusada pelo PayPal: 401 (comportamento que já era o certo)', async () => {
    http.request.mockResolvedValue({ verification_status: 'FAILURE' });
    const res = await request(app.getHttpServer())
      .post('/public/webhooks/paypal')
      .set('paypal-transmission-id', 't-1')
      .set('paypal-transmission-time', '2026-09-28T00:00:00Z')
      .set('paypal-cert-url', 'https://api.paypal.com/v1/notifications/certs/C')
      .set('paypal-auth-algo', 'SHA256withRSA')
      .set('paypal-transmission-sig', 'falsa')
      .send({ event_type: 'PAYMENT.SALE.COMPLETED' });

    expect(res.status).toBe(401);
  });

  it('corpo que não é JSON: resposta controlada, nunca 500', async () => {
    const res = await request(app.getHttpServer())
      .post('/public/webhooks/paypal')
      .set('Content-Type', 'application/json')
      .send('{nao-e-json');

    expect(res.status).toBeLessThan(500);
  });
});
