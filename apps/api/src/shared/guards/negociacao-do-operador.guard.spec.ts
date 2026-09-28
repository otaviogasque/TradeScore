import { NotFoundException } from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { NegociacaoDoOperadorGuard } from './negociacao-do-operador.guard';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { ChargesController } from '../../modules/billing/presentation/charges.controller';
import { CheckoutLinkController } from '../../modules/billing/presentation/checkout-link.controller';
import { CieloChargesController } from '../../modules/billing/presentation/cielo-charges.controller';
import { NegotiationChargePlansController } from '../../modules/billing/presentation/negotiation-charge-plans.controller';
import { PaymentsController } from '../../modules/payments/presentation/payments.controller';

function montar(negociacoes: Record<string, { createdById: string }>, cobrancas: Record<string, string> = {}) {
  const prisma = {
    negotiation: {
      findFirst: jest.fn(async ({ where }: any) => negociacoes[where.id] ?? null),
    },
    charge: {
      findUnique: jest.fn(async ({ where }: any) =>
        cobrancas[where.id] ? { payment: { negotiationId: cobrancas[where.id] } } : null,
      ),
    },
  };
  return { guard: new NegociacaoDoOperadorGuard(prisma as unknown as PrismaService), prisma };
}

const ctx = (user: any, { params = {}, body = {} }: { params?: any; body?: any } = {}) =>
  ({ switchToHttp: () => ({ getRequest: () => ({ user, params, body }) }) }) as any;

const OPERADOR = { id: 'op-1', role: 'OPERATOR' };
const NEGOCIACOES = { 'neg-dele': { createdById: 'op-1' }, 'neg-alheia': { createdById: 'op-2' } };

describe('NegociacaoDoOperadorGuard', () => {
  /**
   * Regressao de 28/09/2026: as rotas de emissao exigiam `generate_links` mas
   * nao conferiam de quem era a negociacao — um operador emitia cobranca na
   * negociacao de outro so tendo o id.
   */
  it.each([
    ['id na URL', { params: { negotiationId: 'neg-alheia' } }],
    ['id no corpo', { body: { negotiationId: 'neg-alheia' } }],
  ])('operador NAO emite em negociacao alheia (%s)', async (_via, req) => {
    const { guard } = montar(NEGOCIACOES);
    await expect(guard.canActivate(ctx(OPERADOR, req))).rejects.toThrow(NotFoundException);
  });

  it.each([
    ['id na URL', { params: { negotiationId: 'neg-dele' } }],
    ['id no corpo', { body: { negotiationId: 'neg-dele' } }],
  ])('operador emite na propria negociacao (%s)', async (_via, req) => {
    const { guard } = montar(NEGOCIACOES);
    await expect(guard.canActivate(ctx(OPERADOR, req))).resolves.toBe(true);
  });

  // Link de checkout so traz o id da cobranca: cobranca -> pagamento -> negociacao.
  it('resolve a negociacao pela cobranca no link de checkout', async () => {
    const { guard } = montar(NEGOCIACOES, { 'chg-alheia': 'neg-alheia', 'chg-dela': 'neg-dele' });

    await expect(guard.canActivate(ctx(OPERADOR, { params: { chargeId: 'chg-alheia' } }))).rejects.toThrow(NotFoundException);
    await expect(guard.canActivate(ctx(OPERADOR, { params: { chargeId: 'chg-dela' } }))).resolves.toBe(true);
  });

  it('recusa quando nao da para saber de qual negociacao se trata', async () => {
    const { guard } = montar(NEGOCIACOES);
    await expect(guard.canActivate(ctx(OPERADOR))).rejects.toThrow(NotFoundException);
  });

  it('recusa negociacao inexistente', async () => {
    const { guard } = montar(NEGOCIACOES);
    await expect(guard.canActivate(ctx(OPERADOR, { body: { negotiationId: 'nope' } }))).rejects.toThrow(NotFoundException);
  });

  // A guarda roda antes da validacao do DTO: o corpo e o JSON cru.
  it('nao se confunde com negotiationId que nao e texto', async () => {
    const { guard } = montar(NEGOCIACOES);
    await expect(
      guard.canActivate(ctx(OPERADOR, { body: { negotiationId: { $ne: null } } })),
    ).rejects.toThrow(NotFoundException);
  });

  it.each(['ADMIN', 'DEV', 'MANAGER'])('%s passa sem consultar o banco', async (role) => {
    const { guard, prisma } = montar(NEGOCIACOES);

    await expect(guard.canActivate(ctx({ id: 'x', role }, { body: { negotiationId: 'neg-alheia' } }))).resolves.toBe(true);
    expect(prisma.negotiation.findFirst).not.toHaveBeenCalled();
  });
});

/**
 * Toda rota que emite cobranca precisa da guarda. Foi a falta de UMA rota numa
 * lista de nove que deixou operador e gestor sem conseguir gerar link — e o
 * mesmo tipo de esquecimento abriria uma rota para negociacao alheia.
 */
describe('rotas de emissao usam a guarda', () => {
  const temGuarda = (classe: any, metodo: string) =>
    (Reflect.getMetadata(GUARDS_METADATA, classe.prototype[metodo]) ?? []).includes(NegociacaoDoOperadorGuard);

  it.each([
    [ChargesController, 'create'],
    [ChargesController, 'createPix'],
    [ChargesController, 'createBoleto'],
    [ChargesController, 'createCard'],
    [CheckoutLinkController, 'generate'],
    [CieloChargesController, 'createCard'],
    [CieloChargesController, 'createPendingCard'],
    [NegotiationChargePlansController, 'generate'],
    [PaymentsController, 'generateLink'],
  ])('%p.%s', (classe, metodo) => {
    expect(temGuarda(classe, metodo)).toBe(true);
  });
});
