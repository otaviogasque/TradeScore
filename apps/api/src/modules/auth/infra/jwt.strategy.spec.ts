import { UnauthorizedException } from '@nestjs/common';
import { JwtStrategy, JWT_USER_CACHE_PREFIX } from './jwt.strategy';
import { AuthRepository } from './auth.repository';
import { TtlCacheService } from '../../../shared/cache/ttl-cache.service';

const activeUser = {
  id: 'usr-1',
  email: 'carlos@test.com',
  role: 'OPERATOR',
  status: 'ACTIVE',
  deletedAt: null,
  customPermissions: null,
};

describe('JwtStrategy', () => {
  const OLD_ENV = process.env.JWT_SECRET;
  let mockAuthRepo: Partial<AuthRepository>;
  let cache: TtlCacheService;
  let strategy: JwtStrategy;

  beforeEach(() => {
    process.env.JWT_SECRET = 'test-secret';
    mockAuthRepo = { findById: jest.fn().mockResolvedValue(activeUser) };
    cache = new TtlCacheService();
    strategy = new JwtStrategy(mockAuthRepo as AuthRepository, cache);
  });

  afterAll(() => {
    process.env.JWT_SECRET = OLD_ENV;
  });

  it('busca no banco na primeira validação e devolve os dados do usuário', async () => {
    const result = await strategy.validate({ sub: 'usr-1', email: 'carlos@test.com', role: 'OPERATOR' });

    expect(mockAuthRepo.findById).toHaveBeenCalledWith('usr-1');
    expect(result).toEqual({
      id: 'usr-1', email: 'carlos@test.com', role: 'OPERATOR', customPermissions: null,
    });
  });

  it('não repete a query numa segunda validação dentro do TTL — usa o cache', async () => {
    await strategy.validate({ sub: 'usr-1', email: 'carlos@test.com', role: 'OPERATOR' });
    await strategy.validate({ sub: 'usr-1', email: 'carlos@test.com', role: 'OPERATOR' });

    expect(mockAuthRepo.findById).toHaveBeenCalledTimes(1);
  });

  it('depois de invalidar o cache (ex.: troca de papel), a próxima validação busca de novo no banco', async () => {
    await strategy.validate({ sub: 'usr-1', email: 'carlos@test.com', role: 'OPERATOR' });

    cache.invalidate(`${JWT_USER_CACHE_PREFIX}usr-1`);
    (mockAuthRepo.findById as jest.Mock).mockResolvedValue({ ...activeUser, role: 'MANAGER' });

    const result = await strategy.validate({ sub: 'usr-1', email: 'carlos@test.com', role: 'OPERATOR' });

    expect(mockAuthRepo.findById).toHaveBeenCalledTimes(2);
    expect(result.role).toBe('MANAGER');
  });

  it('rejeita quando o usuário não existe', async () => {
    (mockAuthRepo.findById as jest.Mock).mockResolvedValue(null);
    await expect(strategy.validate({ sub: 'usr-x', email: 'x@test.com', role: 'OPERATOR' }))
      .rejects.toThrow(UnauthorizedException);
  });

  it('rejeita usuário desativado mesmo vindo do cache (valor cacheado já reflete o estado atual)', async () => {
    (mockAuthRepo.findById as jest.Mock).mockResolvedValue({ ...activeUser, status: 'INACTIVE' });
    await expect(strategy.validate({ sub: 'usr-1', email: 'carlos@test.com', role: 'OPERATOR' }))
      .rejects.toThrow(UnauthorizedException);
  });

  it('rejeita usuário com deletedAt preenchido', async () => {
    (mockAuthRepo.findById as jest.Mock).mockResolvedValue({ ...activeUser, deletedAt: new Date() });
    await expect(strategy.validate({ sub: 'usr-1', email: 'carlos@test.com', role: 'OPERATOR' }))
      .rejects.toThrow(UnauthorizedException);
  });
});
