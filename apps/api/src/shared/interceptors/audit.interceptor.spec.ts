import { of, throwError, lastValueFrom } from 'rxjs';
import { AuditInterceptor } from './audit.interceptor';
import { AuditRepository } from '../../modules/audit/infra/audit.repository';
import { clientIp, clientUserAgent } from '../utils/request-context';

const CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36';

function contexto(req: Record<string, unknown>) {
  return { switchToHttp: () => ({ getRequest: () => req }) } as any;
}

/**
 * VULN-005: o token vale para quem o tiver, então a autoria de uma escrita se
 * contesta pela evidência. Cada registro de auditoria precisa dizer de qual
 * sessão, navegador e IP a ação veio — inclusive quando a ação falha.
 */
describe('AuditInterceptor — origem da ação (VULN-005)', () => {
  let audit: { create: jest.Mock };
  let interceptor: AuditInterceptor;

  const req = (extra: Record<string, unknown> = {}) => ({
    method: 'POST',
    url: '/api/negotiations',
    params: {},
    ip: '10.0.0.1',
    headers: { 'user-agent': CHROME, 'x-forwarded-for': '200.10.20.30, 10.0.0.1' },
    user: { id: 'usr-b', sid: 'sid-da-sessao-b' },
    ...extra,
  });

  beforeEach(() => {
    audit = { create: jest.fn().mockResolvedValue(undefined) };
    interceptor = new AuditInterceptor(audit as unknown as AuditRepository);
  });

  it('grava sessão, navegador e IP do cliente numa escrita bem-sucedida', async () => {
    await lastValueFrom(interceptor.intercept(contexto(req()), { handle: () => of({ id: 'neg-1' }) }));

    expect(audit.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'usr-b',
        sessionId: 'sid-da-sessao-b',
        userAgent: CHROME,
        ipAddress: '200.10.20.30',
      }),
    );
  });

  it('grava a origem também quando a escrita falha', async () => {
    await expect(
      lastValueFrom(interceptor.intercept(contexto(req()), { handle: () => throwError(() => new Error('recusado')) })),
    ).rejects.toThrow('recusado');

    expect(audit.create).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'Falha', sessionId: 'sid-da-sessao-b', userAgent: CHROME }),
    );
  });

  it('sem sid no usuário (ex.: sessão via cookie do Firebase) grava sem sessão, sem quebrar', async () => {
    await lastValueFrom(
      interceptor.intercept(contexto(req({ user: { id: 'usr-b' } })), { handle: () => of({}) }),
    );
    expect(audit.create).toHaveBeenCalledWith(expect.objectContaining({ sessionId: undefined }));
  });
});

describe('AuditInterceptor — o que entra na trilha', () => {
  let audit: { create: jest.Mock };
  let interceptor: AuditInterceptor;
  const registrar = async (req: Record<string, unknown>, resposta: unknown = {}) => {
    await lastValueFrom(
      interceptor.intercept(
        contexto({ params: {}, headers: {}, user: { id: 'usr-1' }, ...req }),
        { handle: () => of(resposta) },
      ),
    );
    return audit.create.mock.calls[0]?.[0];
  };
  const ID = '3fa85f64-5717-4562-b3fc-2c963f66afa6';

  beforeEach(() => {
    audit = { create: jest.fn().mockResolvedValue(undefined) };
    interceptor = new AuditInterceptor(audit as unknown as AuditRepository);
  });

  it('rota fora do mapa também é registrada, com o segmento como módulo', async () => {
    const log = await registrar({ method: 'POST', url: '/api/rota-nova/x' });
    expect(log).toEqual(expect.objectContaining({ module: 'rota-nova', action: 'Criação' }));
  });

  it('guia e envio ao BigQuery entram com nome legível', async () => {
    expect(await registrar({ method: 'PATCH', url: '/api/guide/sections/negociacao/title', params: { sectionId: 'negociacao' } }))
      .toEqual(expect.objectContaining({ module: 'guia', entityId: 'negociacao', details: 'Renomeou a seção do guia' }));
    audit.create.mockClear();
    expect(await registrar({ method: 'POST', url: '/api/bigquery-writeback/flush-manual' }))
      .toEqual(expect.objectContaining({ module: 'integrações', details: 'Enviou manualmente os status pendentes ao BigQuery' }));
  });

  it('blacklist e endereço não viram "Criou/Excluiu o inadimplente"', async () => {
    expect((await registrar({ method: 'POST', url: `/api/customers/${ID}/blacklist`, params: { id: ID } })).details)
      .toBe('Adicionou o inadimplente à blacklist');
    audit.create.mockClear();
    expect((await registrar({ method: 'DELETE', url: `/api/customers/${ID}/addresses/${ID}`, params: { id: ID, addressId: ID } })).details)
      .toBe('Excluiu endereço do inadimplente');
  });

  it('aprovação registra a decisão; comprovante registra validado/rejeitado', async () => {
    expect((await registrar({ method: 'PUT', url: `/api/negotiations/${ID}/discount-approval`, params: { id: ID }, body: { decision: 'rejected' } })).details)
      .toMatch(/^Rejeitou a negociação/);
    audit.create.mockClear();
    expect((await registrar({ method: 'PATCH', url: `/api/receipts/${ID}/status`, params: { id: ID }, body: { status: 'validado' } })).details)
      .toBe('Validou o comprovante');
  });

  it('entityId: usa outros nomes de parâmetro e, na criação, o id da resposta', async () => {
    expect((await registrar({ method: 'POST', url: `/api/billing/negotiations/${ID}/charge-plans`, params: { negotiationId: ID } })).entityId)
      .toBe(ID);
    audit.create.mockClear();
    expect((await registrar({ method: 'POST', url: '/api/negotiations' }, { id: 'neg-novo' })).entityId).toBe('neg-novo');
  });
});

describe('request-context', () => {
  it('IP: primeiro item do x-forwarded-for; senão req.ip; senão unknown', () => {
    expect(clientIp({ headers: { 'x-forwarded-for': ' 1.2.3.4 , 5.6.7.8' } })).toBe('1.2.3.4');
    expect(clientIp({ headers: {}, ip: '9.9.9.9' })).toBe('9.9.9.9');
    expect(clientIp({ headers: { 'x-forwarded-for': '' } })).toBe('unknown');
  });

  it('User-Agent: aparado e limitado a 300 caracteres; vazio vira undefined', () => {
    expect(clientUserAgent({ headers: { 'user-agent': '  curl/8  ' } })).toBe('curl/8');
    expect(clientUserAgent({ headers: { 'user-agent': 'x'.repeat(5000) } })).toHaveLength(300);
    expect(clientUserAgent({ headers: { 'user-agent': '   ' } })).toBeUndefined();
    expect(clientUserAgent({ headers: {} })).toBeUndefined();
  });
});
