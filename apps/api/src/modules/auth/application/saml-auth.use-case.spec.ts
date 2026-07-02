import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { SamlAuthUseCase } from './saml-auth.use-case';
import { AuthRepository } from '../infra/auth.repository';
import { AuditRepository } from '../../audit/infra/audit.repository';

const mockActiveUser = {
  id: 'usr-001',
  name: 'João Silva',
  email: 'joao@tradestars.com.br',
  role: 'OPERATOR',
  status: 'ACTIVE',
};

const mockAuthRepository: Partial<AuthRepository> = {
  findOrCreateBySaml: jest.fn(),
  saveRefreshTokenHash: jest.fn().mockResolvedValue(undefined),
};

const mockJwtService: Partial<JwtService> = {
  sign: jest.fn().mockReturnValue('mock_token'),
};

const mockAuditRepository: Partial<AuditRepository> = {
  create: jest.fn().mockResolvedValue(undefined),
};

describe('SamlAuthUseCase', () => {
  let useCase: SamlAuthUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    useCase = new SamlAuthUseCase(
      mockAuthRepository as AuthRepository,
      mockJwtService as JwtService,
      mockAuditRepository as AuditRepository,
    );
  });

  // ─── Fluxo de sucesso ────────────────────────────────────────────────────────

  describe('login bem-sucedido', () => {
    beforeEach(() => {
      (mockAuthRepository.findOrCreateBySaml as jest.Mock).mockResolvedValue(mockActiveUser);
    });

    it('retorna accessToken e refreshToken', async () => {
      const result = await useCase.execute({ email: 'joao@tradestars.com.br', displayName: 'João' });
      expect(result.accessToken).toBe('mock_token');
      expect(result.refreshToken).toBe('mock_token');
    });

    it('retorna dados do usuário sem campos sensíveis', async () => {
      const result = await useCase.execute({ email: 'joao@tradestars.com.br', displayName: 'João' });
      expect(result.user.id).toBe('usr-001');
      expect(result.user.email).toBe('joao@tradestars.com.br');
      expect((result.user as any).passwordHash).toBeUndefined();
      expect((result.user as any).refreshTokenHash).toBeUndefined();
    });

    it('salva hash do refresh token no repositório', async () => {
      await useCase.execute({ email: 'joao@tradestars.com.br', displayName: 'João' });
      expect(mockAuthRepository.saveRefreshTokenHash).toHaveBeenCalledWith('usr-001', expect.any(String));
    });

    it('registra evento de auditoria sem bloquear o fluxo', async () => {
      (mockAuditRepository.create as jest.Mock).mockRejectedValue(new Error('audit down'));
      await expect(useCase.execute({ email: 'joao@tradestars.com.br', displayName: 'João' })).resolves.toBeDefined();
    });
  });

  // ─── Mapeamento de roles ─────────────────────────────────────────────────────

  describe('mapeamento de roles para o frontend', () => {
    it.each([
      ['ADMIN', 'admin'],
      ['MANAGER', 'gestor'],
      ['OPERATOR', 'operador'],
      ['DEV', 'dev'],
    ])('role Prisma "%s" é mapeado para "%s"', async (prismaRole, expectedFrontend) => {
      (mockAuthRepository.findOrCreateBySaml as jest.Mock).mockResolvedValue({
        ...mockActiveUser,
        role: prismaRole,
      });
      const result = await useCase.execute({ email: 'joao@tradestars.com.br', displayName: 'João' });
      expect(result.user.role).toBe(expectedFrontend);
    });
  });

  // ─── Usuário inativo ─────────────────────────────────────────────────────────

  describe('usuário INACTIVE', () => {
    it('lança UnauthorizedException para usuário desativado', async () => {
      (mockAuthRepository.findOrCreateBySaml as jest.Mock).mockResolvedValue({
        ...mockActiveUser,
        status: 'INACTIVE',
      });
      await expect(
        useCase.execute({ email: 'desativado@tradestars.com.br', displayName: 'Fulano' }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('não gera tokens para usuário INACTIVE', async () => {
      (mockAuthRepository.findOrCreateBySaml as jest.Mock).mockResolvedValue({
        ...mockActiveUser,
        status: 'INACTIVE',
      });
      await useCase.execute({ email: 'desativado@tradestars.com.br', displayName: 'Fulano' }).catch(() => {});
      expect(mockJwtService.sign).not.toHaveBeenCalled();
    });

    it('não salva refresh token para usuário INACTIVE', async () => {
      (mockAuthRepository.findOrCreateBySaml as jest.Mock).mockResolvedValue({
        ...mockActiveUser,
        status: 'INACTIVE',
      });
      await useCase.execute({ email: 'desativado@tradestars.com.br', displayName: 'Fulano' }).catch(() => {});
      expect(mockAuthRepository.saveRefreshTokenHash).not.toHaveBeenCalled();
    });

    it('bloqueia primeiro login — novo usuário criado como INACTIVE aguarda aprovação', async () => {
      // Simula findOrCreateBySaml retornando usuário recém-criado como INACTIVE
      (mockAuthRepository.findOrCreateBySaml as jest.Mock).mockResolvedValue({
        ...mockActiveUser,
        email: 'novo@tradestars.com.br',
        status: 'INACTIVE',
      });
      await expect(
        useCase.execute({ email: 'novo@tradestars.com.br', displayName: 'Novo Colaborador' }),
      ).rejects.toThrow(UnauthorizedException);
      expect(mockJwtService.sign).not.toHaveBeenCalled();
      expect(mockAuthRepository.saveRefreshTokenHash).not.toHaveBeenCalled();
    });
  });

  // ─── Email ausente ────────────────────────────────────────────────────────────

  describe('email ausente no perfil', () => {
    it('lança UnauthorizedException quando profile não tem email', async () => {
      await expect(useCase.execute({})).rejects.toThrow(UnauthorizedException);
    });

    it('lança UnauthorizedException para email vazio', async () => {
      await expect(useCase.execute({ email: '' })).rejects.toThrow(UnauthorizedException);
    });

    it('não chama findOrCreateBySaml quando email está ausente', async () => {
      await useCase.execute({}).catch(() => {});
      expect(mockAuthRepository.findOrCreateBySaml).not.toHaveBeenCalled();
    });
  });

  // ─── Validação de formato de email ───────────────────────────────────────────

  describe('validação de formato de email', () => {
    it('lança UnauthorizedException quando nameID não é um email válido', async () => {
      await expect(useCase.execute({ nameID: 'nao-e-um-email' })).rejects.toThrow(UnauthorizedException);
    });

    it('lança UnauthorizedException quando nameID é apenas um nome de usuário sem domínio', async () => {
      await expect(useCase.execute({ nameID: 'joaosilva' })).rejects.toThrow(UnauthorizedException);
    });

    it('lança UnauthorizedException quando email do profile está malformado', async () => {
      await expect(useCase.execute({ email: 'nao@' })).rejects.toThrow(UnauthorizedException);
    });

    it('não chama findOrCreateBySaml para email malformado no nameID', async () => {
      await useCase.execute({ nameID: 'not-an-email' }).catch(() => {});
      expect(mockAuthRepository.findOrCreateBySaml).not.toHaveBeenCalled();
    });
  });

  // ─── Extração de email de múltiplos formatos de profile ──────────────────────

  describe('extração de email de diferentes formatos de profile SAML', () => {
    beforeEach(() => {
      (mockAuthRepository.findOrCreateBySaml as jest.Mock).mockResolvedValue(mockActiveUser);
    });

    it('extrai email do campo padrão do profile', async () => {
      await expect(useCase.execute({ email: 'joao@tradestars.com.br' })).resolves.toBeDefined();
      expect(mockAuthRepository.findOrCreateBySaml).toHaveBeenCalledWith('joao@tradestars.com.br', expect.any(String));
    });

    it('extrai email do claim SAML XML (schemas.xmlsoap.org)', async () => {
      const profile = {
        'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress': 'joao@tradestars.com.br',
      };
      await expect(useCase.execute(profile)).resolves.toBeDefined();
      expect(mockAuthRepository.findOrCreateBySaml).toHaveBeenCalledWith('joao@tradestars.com.br', expect.any(String));
    });

    it('usa email como nome quando displayName não está disponível', async () => {
      await useCase.execute({ email: 'joao@tradestars.com.br' });
      expect(mockAuthRepository.findOrCreateBySaml).toHaveBeenCalledWith(
        'joao@tradestars.com.br',
        'joao@tradestars.com.br',
      );
    });

    it('normaliza email para lowercase antes de prosseguir', async () => {
      await useCase.execute({ email: 'JOAO@TRADESTARS.COM.BR', displayName: 'João' });
      expect(mockAuthRepository.findOrCreateBySaml).toHaveBeenCalledWith(
        'joao@tradestars.com.br',
        expect.any(String),
      );
    });
  });
});
