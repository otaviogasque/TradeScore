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
