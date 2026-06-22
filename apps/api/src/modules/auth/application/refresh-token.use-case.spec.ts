import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { RefreshTokenUseCase } from './refresh-token.use-case';
import { AuthRepository } from '../infra/auth.repository';

const mockUser = {
  id: 'usr-001',
  email: 'admin@test.com',
  role: 'ADMIN',
  refreshTokenHash: 'stored_hash',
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
    );
  });

  it('retorna novos access e refresh tokens quando refresh token é válido', async () => {
    (mockJwtService.verify as jest.Mock).mockReturnValue({
      sub: 'usr-001',
      email: 'admin@test.com',
      role: 'ADMIN',
    });
    (mockAuthRepository.findById as jest.Mock).mockResolvedValue(mockUser);
    jest.spyOn(bcrypt, 'compare').mockResolvedValue(true as never);
    jest.spyOn(bcrypt, 'hash').mockResolvedValue('new_hashed_refresh' as never);

    const result = await useCase.execute('valid_refresh_token');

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
    jest.spyOn(bcrypt, 'compare').mockResolvedValue(true as never);
    jest.spyOn(bcrypt, 'hash').mockResolvedValue('new_hashed_refresh' as never);

    await useCase.execute('valid_refresh_token');

    expect(mockAuthRepository.saveRefreshTokenHash).toHaveBeenCalledWith(
      'usr-001',
      'new_hashed_refresh',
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
    jest.spyOn(bcrypt, 'compare').mockResolvedValue(false as never);

    await expect(useCase.execute('token_adulterado')).rejects.toThrow(UnauthorizedException);
  });
});
