import { LogoutUseCase } from './logout.use-case';
import { AuthRepository } from '../infra/auth.repository';
import { AuditRepository } from '../../audit/infra/audit.repository';
import { TokenDenylistService } from '../../../shared/guards/token-denylist.service';

function makeJwt(payload: object): string {
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `header.${encoded}.sig`;
}

const mockAuthRepository: Partial<AuthRepository> = {
  saveRefreshTokenHash: jest.fn().mockResolvedValue(undefined),
};

const mockAuditRepository: Partial<AuditRepository> = {
  create: jest.fn().mockResolvedValue(undefined),
};

describe('LogoutUseCase', () => {
  let useCase: LogoutUseCase;
  let denylist: TokenDenylistService;

  beforeEach(() => {
    jest.clearAllMocks();
    denylist = new TokenDenylistService();
    useCase = new LogoutUseCase(
      mockAuthRepository as AuthRepository,
      mockAuditRepository as AuditRepository,
      denylist,
    );
  });

  it('revoga o refresh token salvando null no repositório', async () => {
    await useCase.execute('usr-001');
    expect(mockAuthRepository.saveRefreshTokenHash).toHaveBeenCalledWith('usr-001', null);
  });

  it('adiciona jti ao denylist quando access token fornecido com jti', async () => {
    const token = makeJwt({ sub: 'usr-001', jti: 'jti-abc', exp: 9999999999 });
    jest.spyOn(denylist, 'add');

    await useCase.execute('usr-001', token);

    expect(denylist.add).toHaveBeenCalledWith('jti-abc', 9999999999 * 1000);
    expect(denylist.has('jti-abc')).toBe(true);
  });

  it('usa fallback sub:iat como tokenId quando jti ausente', async () => {
    const token = makeJwt({ sub: 'usr-001', iat: 1700000000 });
    jest.spyOn(denylist, 'add');

    await useCase.execute('usr-001', token);

    expect(denylist.add).toHaveBeenCalledWith('usr-001:1700000000', undefined);
  });

  it('não falha quando access token está ausente', async () => {
    await expect(useCase.execute('usr-001')).resolves.toBeUndefined();
    expect(mockAuthRepository.saveRefreshTokenHash).toHaveBeenCalledWith('usr-001', null);
  });

  it('ignora token malformado sem lançar exceção', async () => {
    await expect(useCase.execute('usr-001', 'token.invalido')).resolves.toBeUndefined();
    expect(mockAuthRepository.saveRefreshTokenHash).toHaveBeenCalled();
  });

  it('não bloqueia o fluxo quando a auditoria falha', async () => {
    (mockAuditRepository.create as jest.Mock).mockRejectedValue(new Error('audit down'));
    await expect(useCase.execute('usr-001')).resolves.toBeUndefined();
  });
});
