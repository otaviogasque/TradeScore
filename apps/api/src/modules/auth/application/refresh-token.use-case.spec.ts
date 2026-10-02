import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createHash } from 'crypto';
import { RefreshTokenUseCase } from './refresh-token.use-case';
import { AuthRepository } from '../infra/auth.repository';
import { TtlCacheService } from '../../../shared/cache/ttl-cache.service';

const VALID_TOKEN = 'valid_refresh_token';
const VALID_TOKEN_HASH = createHash('sha256').update(VALID_TOKEN).digest('hex');

const mockUser = {
  id: 'usr-001',
  email: 'admin@test.com',
  role: 'ADMIN',
  refreshTokenHash: VALID_TOKEN_HASH,
};

const mockAuthRepository: Partial<AuthRepository> = {
  findById: jest.fn(),
  saveRefreshTokenHash: jest.fn().mockResolvedValue(undefined),
};

const mockJwtService: Partial<JwtService> = {
  verify: jest.fn(),
  sign: jest.fn().mockReturnValue('new_mock_token'),
};

describe('RefreshTokenUseCase', () => {
  let useCase: RefreshTokenUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    useCase = new RefreshTokenUseCase(
      mockAuthRepository as AuthRepository,
      mockJwtService as JwtService,
      new TtlCacheService(),
    );
  });

  it('retorna novos access e refresh tokens quando refresh token é válido', async () => {
    (mockJwtService.verify as jest.Mock).mockReturnValue({
      sub: 'usr-001',
      email: 'admin@test.com',
      role: 'ADMIN',
    });
    (mockAuthRepository.findById as jest.Mock).mockResolvedValue(mockUser);

    const result = await useCase.execute(VALID_TOKEN);

    expect(result.accessToken).toBe('new_mock_token');
    expect(result.refreshToken).toBe('new_mock_token');
  });

  it('salva o hash do novo refresh token no repositório', async () => {
    (mockJwtService.verify as jest.Mock).mockReturnValue({
      sub: 'usr-001',
      email: 'admin@test.com',
      role: 'ADMIN',
    });
    (mockAuthRepository.findById as jest.Mock).mockResolvedValue(mockUser);

    await useCase.execute(VALID_TOKEN);

    expect(mockAuthRepository.saveRefreshTokenHash).toHaveBeenCalledWith(
      'usr-001',
      expect.any(String),
    );
  });

  it('lança UnauthorizedException quando JWT é inválido ou expirado', async () => {
    (mockJwtService.verify as jest.Mock).mockImplementation(() => {
      throw new Error('jwt expired');
    });

    await expect(useCase.execute('expired_token')).rejects.toThrow(UnauthorizedException);
  });

  it('lança UnauthorizedException quando usuário não é encontrado', async () => {
    (mockJwtService.verify as jest.Mock).mockReturnValue({ sub: 'usr-ghost' });
    (mockAuthRepository.findById as jest.Mock).mockResolvedValue(null);

    await expect(useCase.execute('token')).rejects.toThrow(UnauthorizedException);
  });

  it('lança UnauthorizedException quando refreshTokenHash é null (sessão revogada)', async () => {
    (mockJwtService.verify as jest.Mock).mockReturnValue({ sub: 'usr-001' });
    (mockAuthRepository.findById as jest.Mock).mockResolvedValue({
      ...mockUser,
      refreshTokenHash: null,
    });

    await expect(useCase.execute('token')).rejects.toThrow(UnauthorizedException);
  });

  it('lança UnauthorizedException quando token não corresponde ao hash armazenado', async () => {
    (mockJwtService.verify as jest.Mock).mockReturnValue({
      sub: 'usr-001',
      email: 'admin@test.com',
      role: 'ADMIN',
    });
    (mockAuthRepository.findById as jest.Mock).mockResolvedValue(mockUser);

    await expect(useCase.execute('token_adulterado')).rejects.toThrow(UnauthorizedException);
  });
});
