import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { LoginUseCase } from './login.use-case';
import { AuthRepository } from '../infra/auth.repository';
import { AuditRepository } from '../../audit/infra/audit.repository';

const mockUser = {
  id: 'usr-001',
  name: 'Admin Test',
  email: 'admin@test.com',
  passwordHash: 'hashed_password',
  role: 'ADMIN',
  status: 'ACTIVE',
  refreshTokenHash: null,
};

const mockAuthRepository: Partial<AuthRepository> = {
  findByEmail: jest.fn(),
  saveRefreshTokenHash: jest.fn().mockResolvedValue(undefined),
};

const mockJwtService: Partial<JwtService> = {
  sign: jest.fn().mockReturnValue('mock_token'),
};

const mockAuditRepository: Partial<AuditRepository> = {
  create: jest.fn().mockResolvedValue(undefined),
};

describe('LoginUseCase', () => {
  let useCase: LoginUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    useCase = new LoginUseCase(
      mockAuthRepository as AuthRepository,
      mockJwtService as JwtService,
      mockAuditRepository as AuditRepository,
    );
  });

  it('retorna tokens e dados do usuário em login válido', async () => {
    (mockAuthRepository.findByEmail as jest.Mock).mockResolvedValue(mockUser);
    jest.spyOn(bcrypt, 'compare').mockResolvedValue(true as never);
    jest.spyOn(bcrypt, 'hash').mockResolvedValue('hashed_refresh' as never);

    const result = await useCase.execute('admin@test.com', 'senha123');

    expect(result.accessToken).toBe('mock_token');
    expect(result.refreshToken).toBe('mock_token');
    expect(result.user.email).toBe('admin@test.com');
    expect(result.user.role).toBe('admin');
  });

  it('mapeia role ADMIN para "admin"', async () => {
    (mockAuthRepository.findByEmail as jest.Mock).mockResolvedValue(mockUser);
    jest.spyOn(bcrypt, 'compare').mockResolvedValue(true as never);
    jest.spyOn(bcrypt, 'hash').mockResolvedValue('hashed' as never);

    const result = await useCase.execute('admin@test.com', 'senha');
    expect(result.user.role).toBe('admin');
  });

  it('mapeia role MANAGER para "gestor"', async () => {
    (mockAuthRepository.findByEmail as jest.Mock).mockResolvedValue({ ...mockUser, role: 'MANAGER' });
    jest.spyOn(bcrypt, 'compare').mockResolvedValue(true as never);
    jest.spyOn(bcrypt, 'hash').mockResolvedValue('hashed' as never);

    const result = await useCase.execute('admin@test.com', 'senha');
    expect(result.user.role).toBe('gestor');
  });

  it('lança UnauthorizedException quando usuário não existe', async () => {
    (mockAuthRepository.findByEmail as jest.Mock).mockResolvedValue(null);

    await expect(useCase.execute('nao@existe.com', 'senha')).rejects.toThrow(UnauthorizedException);
  });

  it('lança UnauthorizedException quando senha incorreta', async () => {
    (mockAuthRepository.findByEmail as jest.Mock).mockResolvedValue(mockUser);
    jest.spyOn(bcrypt, 'compare').mockResolvedValue(false as never);

    await expect(useCase.execute('admin@test.com', 'senha_errada')).rejects.toThrow(UnauthorizedException);
  });

  it('salva hash do refresh token no repositório', async () => {
    (mockAuthRepository.findByEmail as jest.Mock).mockResolvedValue(mockUser);
    jest.spyOn(bcrypt, 'compare').mockResolvedValue(true as never);
    jest.spyOn(bcrypt, 'hash').mockResolvedValue('hashed_refresh' as never);

    await useCase.execute('admin@test.com', 'senha123');

    expect(mockAuthRepository.saveRefreshTokenHash).toHaveBeenCalledWith('usr-001', expect.any(String));
  });

  it('registra evento de audit sem bloquear o fluxo', async () => {
    (mockAuthRepository.findByEmail as jest.Mock).mockResolvedValue(mockUser);
    jest.spyOn(bcrypt, 'compare').mockResolvedValue(true as never);
    jest.spyOn(bcrypt, 'hash').mockResolvedValue('hashed' as never);
    (mockAuditRepository.create as jest.Mock).mockRejectedValue(new Error('audit failed'));

    await expect(useCase.execute('admin@test.com', 'senha123')).resolves.toBeDefined();
  });
});
