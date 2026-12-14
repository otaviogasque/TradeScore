import { CanActivate, ExecutionContext, INestApplication } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request = require('supertest');
import { SettingsController } from './settings.controller';
import { ListSettingsUseCase } from '../application/list-settings.use-case';
import { UpsertSettingUseCase } from '../application/upsert-setting.use-case';
import { CommissionsController } from '../../commissions/presentation/commissions.controller';
import { GetCommissionsUseCase } from '../../commissions/application/get-commissions.use-case';
import { ListCommissionRulesUseCase } from '../../commissions/application/list-commission-rules.use-case';
import { UpsertCommissionRuleUseCase } from '../../commissions/application/update-commission-rate.use-case';
import { ListPaymentMethodsInUseUseCase } from '../../commissions/application/list-payment-methods-in-use.use-case';
import { CommissionConfigUseCase } from '../../commissions/application/commission-config.use-case';
import { JwtAuthGuard } from '../../../shared/guards/jwt-auth.guard';
import { RolesGuard } from '../../../shared/guards/roles.guard';

/**
 * VULN-008 (01/10/2026): operador lia GET /settings (CNPJ, contatos, juros,
 * multa) e GET /commissions/rules. Teste no nível HTTP, com o RolesGuard real —
 * é o 403 que o atacante vê que importa.
 *
 * A autenticação é trocada por uma que lê o papel do header `x-papel`: o que está
 * sob teste é a autorização por papel, não o JWT.
 */
class AutenticacaoDeTeste implements CanActivate {
  canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest();
    req.user = { id: 'usr-1', role: req.headers['x-papel'] };
    return true;
  }
}

const CONFIGURACOES = {
  company_cnpj: '00.000.000/0001-00',
  company_email: 'contato@empresa.com',
  max_discount_percent: '15',
  late_payment_penalty_percent: '2',
};

describe('Leitura de configurações e regras de comissão por papel (VULN-008)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [SettingsController, CommissionsController],
      providers: [
        { provide: ListSettingsUseCase, useValue: { execute: jest.fn().mockResolvedValue(CONFIGURACOES) } },
        { provide: UpsertSettingUseCase, useValue: {} },
        { provide: GetCommissionsUseCase, useValue: { execute: jest.fn().mockResolvedValue([]) } },
        { provide: ListCommissionRulesUseCase, useValue: { execute: jest.fn().mockResolvedValue([{ paymentMethod: 'PIX', percentage: 6 }]) } },
        { provide: UpsertCommissionRuleUseCase, useValue: {} },
        { provide: ListPaymentMethodsInUseUseCase, useValue: { execute: jest.fn().mockResolvedValue(['PIX']) } },
        { provide: CommissionConfigUseCase, useValue: { get: jest.fn().mockResolvedValue({ tiers: [], partnerUserId: null, negotiatorShare: 100 }) } },
        // Ordem importa: autentica, depois checa papel — como em app.module.ts.
        { provide: APP_GUARD, useClass: AutenticacaoDeTeste },
        { provide: APP_GUARD, useClass: RolesGuard },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(() => app.close());

  const get = (rota: string, papel: string) => request(app.getHttpServer()).get(rota).set('x-papel', papel);

  describe('operador', () => {
    it.each(['/settings', '/commissions/rules', '/commissions/rules/payment-methods', '/commissions/config'])('PoC: GET %s → 403', async (rota) => {
      const res = await get(rota, 'OPERATOR');
      expect(res.status).toBe(403);
      expect(JSON.stringify(res.body)).not.toContain('00.000.000/0001-00');
    });

    // Minimização: o que a tela de negociação precisa, e nada além.
    // Os dois tetos que a tela de negociação aplica: desconto sem aprovação e
    // valor proposto máximo sobre a dívida (07/12/2026).
    it('GET /settings/discount-limit → só os tetos da negociação', async () => {
      const res = await get('/settings/discount-limit', 'OPERATOR');
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ maxDiscountPercent: 15, maxProposedPercent: 120 });
    });

    it('continua vendo as próprias comissões (GET /commissions)', async () => {
      expect((await get('/commissions', 'OPERATOR')).status).toBe(200);
    });
  });

  describe.each(['MANAGER', 'ADMIN', 'DEV'])('%s', (papel) => {
    it('lê configurações e regras de comissão', async () => {
      expect((await get('/settings', papel)).body).toMatchObject({ company_cnpj: '00.000.000/0001-00' });
      expect((await get('/commissions/rules', papel)).status).toBe(200);
      expect((await get('/commissions/rules/payment-methods', papel)).status).toBe(200);
      expect((await get('/commissions/config', papel)).status).toBe(200);
    });
  });
});
