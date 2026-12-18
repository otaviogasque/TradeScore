import { createHmac } from 'crypto';
import { UnauthorizedException } from '@nestjs/common';
import { HandleClicksignWebhookUseCase, isValidClicksignHmac } from './handle-clicksign-webhook.use-case';

const SECRET = 'segredo-de-teste';
const sign = (raw: Buffer) => `sha256=${createHmac('sha256', SECRET).update(raw).digest('hex')}`;

function payload(over: any = {}) {
  return {
    event: { name: 'auto_close', data: null, occurred_at: '2026-12-18T10:00:00-03:00' },
    document: {
      key: 'doc-1',
      filename: 'Termo de Confissão e Renegociação de Dívida - JOSÉ DA SILVA (1).pdf',
      signers: [
        { email: 'cobranca@tradestars.com.br', name: 'Cobrança' },
        { email: ' Jose@Exemplo.com ', name: 'José da Silva' },
        { email: 'financeiro@TradeStars.com.br', name: 'Financeiro' },
      ],
      ...over.document,
    },
    ...(over.event ? { event: over.event } : {}),
  };
}

function setup(ids: string[] = ['neg-1']) {
  const repo = { findAwaitingTermIds: jest.fn().mockResolvedValue(ids) };
  const updateTerm = { execute: jest.fn().mockResolvedValue({}) };
  const useCase = new HandleClicksignWebhookUseCase(repo as any, updateTerm as any);
  const call = (body: any) => {
    const raw = Buffer.from(JSON.stringify(body));
    return useCase.execute(raw, sign(raw), body);
  };
  return { repo, updateTerm, useCase, call };
}

describe('HandleClicksignWebhookUseCase', () => {
  beforeEach(() => {
    process.env.CLICKSIGN_WEBHOOK_SECRET = SECRET;
  });
  afterEach(() => {
    delete process.env.CLICKSIGN_WEBHOOK_SECRET;
  });

  it('HMAC confere sobre o corpo bruto; corpo alterado ou header ausente é recusado', () => {
    const raw = Buffer.from('{"a":1}');
    expect(isValidClicksignHmac(raw, sign(raw))).toBe(true);
    expect(isValidClicksignHmac(raw, sign(raw).toUpperCase().replace('SHA256=', 'sha256='))).toBe(true);
    expect(isValidClicksignHmac(Buffer.from('{"a": 1}'), sign(raw))).toBe(false);
    expect(isValidClicksignHmac(raw, undefined)).toBe(false);
    expect(isValidClicksignHmac(undefined, sign(raw))).toBe(false);
  });

  it('sem CLICKSIGN_WEBHOOK_SECRET falha em vez de aceitar', () => {
    delete process.env.CLICKSIGN_WEBHOOK_SECRET;
    expect(() => isValidClicksignHmac(Buffer.from('x'), 'sha256=00')).toThrow(/CLICKSIGN_WEBHOOK_SECRET/);
  });

  it('assinatura inválida: 401 e nada marcado', async () => {
    const { useCase, updateTerm } = setup();
    const body = payload();
    await expect(useCase.execute(Buffer.from(JSON.stringify(body)), 'sha256=errado', body)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(updateTerm.execute).not.toHaveBeenCalled();
  });

  it('termo assinado: acha o aluno pelo e-mail (ignora os signatários da TradeStars) e marca OK sem usuário', async () => {
    const { call, repo, updateTerm } = setup();
    await expect(call(payload())).resolves.toEqual({ received: true, negotiationId: 'neg-1' });
    expect(repo.findAwaitingTermIds).toHaveBeenCalledWith('jose@exemplo.com', 'José da Silva');
    expect(updateTerm.execute).toHaveBeenCalledWith('neg-1', { status: 'OK' }, null);
  });

  it('aluno sem e-mail no signatário: usa o nome do título, sem "(1)" e sem ".pdf"', async () => {
    const { call, repo } = setup();
    await call(payload({ document: { signers: [{ email: 'cobranca@tradestars.com.br', name: 'Cobrança' }] } }));
    expect(repo.findAwaitingTermIds).toHaveBeenCalledWith(null, 'JOSÉ DA SILVA');
  });

  it.each([
    ['outro evento', { event: { name: 'sign' } }],
    ['outro documento', { document: { filename: 'DISTRATO - ALDEIA - JOSÉ DA SILVA.pdf' } }],
    ['contrato de confidencialidade', { document: { filename: 'TERMO DE CONFIDENCIALIDADE E NÃO CONCORRÊNCIA X.pdf' } }],
  ])('ignora %s', async (_caso, over) => {
    const { call, repo, updateTerm } = setup();
    await expect(call(payload(over))).resolves.toEqual({ received: true, ignored: true });
    expect(repo.findAwaitingTermIds).not.toHaveBeenCalled();
    expect(updateTerm.execute).not.toHaveBeenCalled();
  });

  it('nome sem acento e em maiúsculas também é termo', async () => {
    const { call, updateTerm } = setup();
    await call(payload({ document: { filename: 'TERMO DE CONFISSAO E RENEGOCIACAO DE DIVIDA - JOSE.pdf' } }));
    expect(updateTerm.execute).toHaveBeenCalled();
  });

  it('mais de um signatário externo: não adivinha', async () => {
    const { call, repo } = setup();
    await call(
      payload({ document: { signers: [{ email: 'a@x.com', name: 'A' }, { email: 'b@x.com', name: 'B' }] } }),
    );
    expect(repo.findAwaitingTermIds).not.toHaveBeenCalled();
  });

  it.each([[[]], [['neg-1', 'neg-2']]])('com %j negociações esperando termo não marca nada', async (ids) => {
    const { call, updateTerm } = setup(ids);
    await expect(call(payload())).resolves.toEqual({ received: true, matched: ids.length });
    expect(updateTerm.execute).not.toHaveBeenCalled();
  });
});
