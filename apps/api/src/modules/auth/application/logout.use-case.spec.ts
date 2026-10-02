import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { LogoutUseCase } from './logout.use-case';
import { SamlAuthUseCase } from './saml-auth.use-case';
import { RefreshTokenUseCase } from './refresh-token.use-case';
import { AuthRepository } from '../infra/auth.repository';
import { JwtStrategy } from '../infra/jwt.strategy';
import { AuditRepository } from '../../audit/infra/audit.repository';
import { TtlCacheService } from '../../../shared/cache/ttl-cache.service';

/**
 * VULN-001 (28/09/2026): o access token seguia valendo depois do logout.
 *
 * Estes testes refazem a prova de conceito do relatório com tokens assinados de
 * verdade — login, captura do token, logout, reenvio do token capturado — em vez
 * de mockar o JWT. A falha original estava justamente na costura entre as peças
 * (rota pública sem `req.user`, denylist em memória por instância), e um teste
 * de peça isolada não a teria pego.
 */
describe('LogoutUseCase — revogação de sessão (VULN-001)', () => {
  const ENV = { ...process.env };
  let banco: { id: string; email: string; name: string; role: string; status: string; deletedAt: null; refreshTokenHash: string | null; customPermissions: null };
  let jwt: JwtService;
  let cache: TtlCacheService;
  let repo: Partial<AuthRepository>;
  let audit: Partial<AuditRepository>;
  let login: SamlAuthUseCase;
  let logout: LogoutUseCase;
  let refresh: RefreshTokenUseCase;
  let strategy: JwtStrategy;

  // Decodifica e valida como o passport faria antes de chamar validate().
  const usarToken = (accessToken: string) => strategy.validate(jwt.verify(accessToken, { secret: process.env.JWT_SECRET }));

  beforeEach(() => {
    process.env.JWT_SECRET = 'segredo-de-teste-access';
    process.env.JWT_REFRESH_SECRET = 'segredo-de-teste-refresh';
    banco = {
      id: 'usr-001', email: 'op@tradestars.com.br', name: 'Op', role: 'OPERATOR', status: 'ACTIVE',
      deletedAt: null, refreshTokenHash: null, customPermissions: null,
    };
    jwt = new JwtService({ secret: process.env.JWT_SECRET, signOptions: { expiresIn: '30m' } });
    cache = new TtlCacheService();
    repo = {
      findOrCreateBySaml: jest.fn().mockImplementation(async () => banco),
      findById: jest.fn().mockImplementation(async (id: string) => (id === banco.id ? { ...banco } : null)),
      saveRefreshTokenHash: jest.fn().mockImplementation(async (_id: string, hash: string | null) => {
        banco.refreshTokenHash = hash;
      }),
    };
    audit = { create: jest.fn().mockResolvedValue(undefined) };
    login = new SamlAuthUseCase(repo as AuthRepository, jwt, audit as AuditRepository);
    logout = new LogoutUseCase(repo as AuthRepository, audit as AuditRepository, jwt, cache);
    refresh = new RefreshTokenUseCase(repo as AuthRepository, jwt, cache);
    strategy = new JwtStrategy(repo as AuthRepository, cache);
  });

  afterAll(() => {
    process.env = ENV;
  });

  it('PoC do relatório: o access token capturado é recusado depois do logout', async () => {
    const { accessToken, refreshToken } = await login.execute({ email: banco.email });
    await expect(usarToken(accessToken)).resolves.toMatchObject({ id: 'usr-001' });

    await logout.execute({ accessToken, refreshToken });

    await expect(usarToken(accessToken)).rejects.toThrow(UnauthorizedException);
  });

  it('o refresh token capturado também morre — não dá para emitir sessão nova', async () => {
    const { accessToken, refreshToken } = await login.execute({ email: banco.email });
    await logout.execute({ accessToken, refreshToken });

    await expect(refresh.execute(refreshToken)).rejects.toThrow(UnauthorizedException);
  });

  it('funciona com o access token já vencido (logout depois de um intervalo)', async () => {
    const { refreshToken } = await login.execute({ email: banco.email });
    const vencido = jwt.sign({ sub: 'usr-001' }, { secret: process.env.JWT_SECRET, expiresIn: -10 });

    await logout.execute({ accessToken: vencido });

    expect(banco.refreshTokenHash).toBeNull();
    await expect(refresh.execute(refreshToken)).rejects.toThrow(UnauthorizedException);
  });

  it('só com o refresh token (access ausente) também encerra', async () => {
    const { refreshToken } = await login.execute({ email: banco.email });
    await logout.execute({ refreshToken });
    expect(banco.refreshTokenHash).toBeNull();
  });

  // Rota pública: sem conferir assinatura, qualquer um derrubaria a sessão alheia.
  it('token forjado com o sub de outra pessoa não encerra a sessão dela', async () => {
    await login.execute({ email: banco.email });
    const forjado = new JwtService({ secret: 'outro-segredo' }).sign({ sub: 'usr-001' });

    await logout.execute({ accessToken: forjado });

    expect(banco.refreshTokenHash).not.toBeNull();
    expect(repo.saveRefreshTokenHash).toHaveBeenCalledTimes(1); // só o do login
  });

  it('sem token nenhum, ou malformado, não faz nada e não lança', async () => {
    await expect(logout.execute({})).resolves.toBeUndefined();
    await expect(logout.execute({ accessToken: 'token.invalido' })).resolves.toBeUndefined();
    expect(repo.saveRefreshTokenHash).not.toHaveBeenCalled();
  });

  it('renovar a sessão invalida o access token anterior', async () => {
    const primeiro = await login.execute({ email: banco.email });
    const renovado = await refresh.execute(primeiro.refreshToken);

    await expect(usarToken(renovado.accessToken)).resolves.toMatchObject({ id: 'usr-001' });
    await expect(usarToken(primeiro.accessToken)).rejects.toThrow(UnauthorizedException);
  });

  it('renovação recusa usuário desativado depois do login', async () => {
    const { refreshToken } = await login.execute({ email: banco.email });
    banco.status = 'INACTIVE';
    await expect(refresh.execute(refreshToken)).rejects.toThrow(UnauthorizedException);
  });

  // VULN-005: o registro do login é a referência — em que navegador a sessão nasceu.
  it('o login grava na auditoria a sessão, o navegador e o IP de origem', async () => {
    const { accessToken } = await login.execute(
      { email: banco.email },
      { ipAddress: '200.10.20.30', userAgent: 'Chrome/141' },
    );
    const { sid } = jwt.decode(accessToken) as { sid: string };

    expect(audit.create).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'Login SAML', sessionId: sid, ipAddress: '200.10.20.30', userAgent: 'Chrome/141' }),
    );
    // A estratégia repassa o mesmo sid para req.user — é ele que o AuditInterceptor grava.
    await expect(usarToken(accessToken)).resolves.toMatchObject({ id: 'usr-001', sid });
  });

  it('falha da auditoria não impede a revogação', async () => {
    (audit.create as jest.Mock).mockRejectedValue(new Error('audit fora'));
    const { accessToken } = await login.execute({ email: banco.email });
    await expect(logout.execute({ accessToken })).resolves.toBeUndefined();
    expect(banco.refreshTokenHash).toBeNull();
  });
});
