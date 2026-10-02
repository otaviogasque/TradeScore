import { getAllowedOrigins, getDiscardedOrigins } from './allowed-origins';
import { CsrfMiddleware } from '../middlewares/csrf.middleware';

// A lista que o .env.example sugere — é a que estava em produção (VULN-002).
const LISTA_COM_LOCALHOST =
  'https://trade-score-web.vercel.app,http://localhost:3000,http://localhost:3002,https://payment.tradestars.com.br';

const producao = (extra: Record<string, string> = {}) =>
  ({ VERCEL_ENV: 'production', NODE_ENV: 'production', FRONTEND_URL_SANDBOX: LISTA_COM_LOCALHOST, ...extra }) as NodeJS.ProcessEnv;

describe('getAllowedOrigins — produção (VULN-002)', () => {
  it('remove localhost mesmo que a variável o inclua', () => {
    expect(getAllowedOrigins(producao())).toEqual([
      'https://trade-score-web.vercel.app',
      'https://payment.tradestars.com.br',
    ]);
  });

  it.each([
    'http://localhost:3000',
    'https://localhost:3000',
    'http://127.0.0.1:3000',
    'https://127.0.0.1',
    'https://[::1]:3000',
    'https://0.0.0.0',
    'https://app.localhost',
    'http://trade-score-web.vercel.app', // HTTP puro, mesmo sendo o domínio certo
    'null',
    'nao-e-url',
  ])('recusa %s', (origem) => {
    expect(getAllowedOrigins(producao({ FRONTEND_URL_SANDBOX: origem }))).toEqual([]);
  });

  it('também filtra a lista padrão, usada quando a variável não existe', () => {
    const env = { VERCEL_ENV: 'production' } as NodeJS.ProcessEnv;
    const origens = getAllowedOrigins(env);
    expect(origens.length).toBeGreaterThan(0);
    expect(origens.every((o) => o.startsWith('https://'))).toBe(true);
    expect(origens.some((o) => o.includes('localhost'))).toBe(false);
  });

  it('informa o que foi descartado, para o log de boot', () => {
    expect(getDiscardedOrigins(producao())).toEqual(['http://localhost:3000', 'http://localhost:3002']);
  });

  it('ignora espaços e itens vazios da lista', () => {
    expect(getAllowedOrigins(producao({ FRONTEND_URL_SANDBOX: ' https://a.com , ,https://b.com ' }))).toEqual([
      'https://a.com',
      'https://b.com',
    ]);
  });
});

describe('getAllowedOrigins — fora de produção', () => {
  // Preview (branch dev) roda com NODE_ENV=production na Vercel e precisa de
  // localhost para quem desenvolve contra a homologação.
  it.each([
    ['preview', { VERCEL_ENV: 'preview', NODE_ENV: 'production' }],
    ['local', { NODE_ENV: 'development' }],
  ])('%s mantém localhost', (_nome, env) => {
    const origens = getAllowedOrigins({ ...env, FRONTEND_URL_SANDBOX: LISTA_COM_LOCALHOST } as NodeJS.ProcessEnv);
    expect(origens).toContain('http://localhost:3000');
  });
});

describe('CsrfMiddleware em produção', () => {
  const ENV = { ...process.env };
  afterEach(() => { process.env = { ...ENV }; });

  const req = (origin: string) => ({ method: 'POST', originalUrl: '/api/auth/session-login', path: '/', headers: { origin } }) as any;

  it('recusa POST vindo de localhost', () => {
    Object.assign(process.env, producao());
    const mw = new CsrfMiddleware();
    expect(() => mw.use(req('http://localhost:3000'), {} as any, jest.fn())).toThrow('Origin não permitida');
  });

  it('aceita POST do front de produção', () => {
    Object.assign(process.env, producao());
    const next = jest.fn();
    new CsrfMiddleware().use(req('https://trade-score-web.vercel.app'), {} as any, next);
    expect(next).toHaveBeenCalled();
  });
});
