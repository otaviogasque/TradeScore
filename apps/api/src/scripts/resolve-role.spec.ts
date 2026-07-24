import { UserRole } from '@prisma/client';
import { CEO_EMAIL, resolveRole, resolveStatus } from './resolve-role';

describe('resolveRole', () => {
  // ─── CEO ────────────────────────────────────────────────────────────────────

  describe('CEO', () => {
    it('retorna ADMIN para o email do CEO independente de setor ou role', () => {
      expect(resolveRole(CEO_EMAIL, null, '')).toBe(UserRole.ADMIN);
      expect(resolveRole(CEO_EMAIL, 'CEO', 'Admin')).toBe(UserRole.ADMIN);
      expect(resolveRole(CEO_EMAIL, 'TEI', 'Dev')).toBe(UserRole.ADMIN);
    });

    it('não retorna ADMIN para email similar mas diferente', () => {
      expect(resolveRole('pipo2@tradestars.com.br', 'CEO', 'Admin')).not.toBe(UserRole.ADMIN);
      expect(resolveRole('PIPO@tradestars.com.br', 'CEO', 'Admin')).not.toBe(UserRole.ADMIN);
    });
  });

  // ─── DEV (setor TEI) ────────────────────────────────────────────────────────

  describe('setor TEI → DEV', () => {
    it('retorna DEV para setor TEI em qualquer capitalização', () => {
      expect(resolveRole('dev@tradestars.com.br', 'TEI', 'Dev')).toBe(UserRole.DEV);
      expect(resolveRole('dev@tradestars.com.br', 'tei', 'Dev')).toBe(UserRole.DEV);
      expect(resolveRole('dev@tradestars.com.br', 'Tei', 'Colaborador')).toBe(UserRole.DEV);
    });

    it('não retorna DEV para setores similares mas diferentes de TEI', () => {
      expect(resolveRole('x@tradestars.com.br', 'TI', 'Dev')).not.toBe(UserRole.DEV);
      expect(resolveRole('x@tradestars.com.br', 'TEIA', 'Dev')).not.toBe(UserRole.DEV);
      expect(resolveRole('x@tradestars.com.br', '', 'Dev')).not.toBe(UserRole.DEV);
    });

    it('não retorna DEV quando setor é null', () => {
      expect(resolveRole('x@tradestars.com.br', null, 'Dev')).not.toBe(UserRole.DEV);
    });
  });

  // ─── MANAGER (Líder e Co-líder) ──────────────────────────────────────────────

  describe('role Líder/Co-líder → MANAGER', () => {
    it('retorna MANAGER para role "Líder" exato', () => {
      expect(resolveRole('lider@tradestars.com.br', 'Vendas', 'Líder')).toBe(UserRole.MANAGER);
    });

    it('retorna MANAGER para role "Líder" com espaços extras', () => {
      expect(resolveRole('lider@tradestars.com.br', 'Vendas', '  Líder  ')).toBe(UserRole.MANAGER);
    });

    it('retorna MANAGER para role "Co-líder" (valor usado no TradeSpot)', () => {
      expect(resolveRole('x@tradestars.com.br', 'Cobrança', 'Co-líder')).toBe(UserRole.MANAGER);
      expect(resolveRole('x@tradestars.com.br', 'Cobrança', '  Co-líder  ')).toBe(UserRole.MANAGER);
    });

    it('é case-sensitive — variações de capitalização caem em OPERATOR', () => {
      expect(resolveRole('x@tradestars.com.br', 'Vendas', 'líder')).toBe(UserRole.OPERATOR);
      expect(resolveRole('x@tradestars.com.br', 'Vendas', 'LÍDER')).toBe(UserRole.OPERATOR);
      expect(resolveRole('x@tradestars.com.br', 'Vendas', 'Co-Líder')).toBe(UserRole.OPERATOR);
      expect(resolveRole('x@tradestars.com.br', 'Vendas', 'co-líder')).toBe(UserRole.OPERATOR);
    });
  });

  // ─── OPERATOR (default) ─────────────────────────────────────────────────────

  describe('fallback → OPERATOR', () => {
    it('retorna OPERATOR para roles desconhecidos', () => {
      expect(resolveRole('x@tradestars.com.br', 'Vendas', 'Colaborador')).toBe(UserRole.OPERATOR);
      expect(resolveRole('x@tradestars.com.br', 'Vendas', 'Qualidade')).toBe(UserRole.OPERATOR);
      expect(resolveRole('x@tradestars.com.br', 'Vendas', 'Admin')).toBe(UserRole.OPERATOR);
    });

    it('retorna OPERATOR para role vazio ou nulo', () => {
      expect(resolveRole('x@tradestars.com.br', 'Vendas', '')).toBe(UserRole.OPERATOR);
      expect(resolveRole('x@tradestars.com.br', 'Vendas', null as any)).toBe(UserRole.OPERATOR);
    });

    it('retorna OPERATOR para setor e role desconhecidos', () => {
      expect(resolveRole('x@tradestars.com.br', null, '')).toBe(UserRole.OPERATOR);
    });
  });

  // ─── resolveStatus ───────────────────────────────────────────────────────────

describe('resolveStatus', () => {
  it('retorna INACTIVE para email com sufixo .desativado', () => {
    expect(resolveStatus('di01@tradestars.com.br.desativado')).toBe('INACTIVE');
    expect(resolveStatus('ld10@tradestars.com.br.desativado')).toBe('INACTIVE');
  });

  it('retorna ACTIVE para email normal', () => {
    expect(resolveStatus('pipo@tradestars.com.br')).toBe('ACTIVE');
    expect(resolveStatus('di05@tradestars.com.br')).toBe('ACTIVE');
  });

  it('não confunde .desativado no meio do email com sufixo', () => {
    expect(resolveStatus('desativado@tradestars.com.br')).toBe('ACTIVE');
    expect(resolveStatus('user.desativado@tradestars.com.br')).toBe('ACTIVE');
  });

  it('é case-sensitive — .DESATIVADO maiúsculo não é detectado', () => {
    expect(resolveStatus('di01@tradestars.com.br.DESATIVADO')).toBe('ACTIVE');
  });
});

  // ─── Precedência ─────────────────────────────────────────────────────────────

  describe('precedência de regras', () => {
    it('CEO tem precedência sobre setor TEI', () => {
      expect(resolveRole(CEO_EMAIL, 'TEI', 'Dev')).toBe(UserRole.ADMIN);
    });

    it('setor TEI tem precedência sobre role Líder', () => {
      expect(resolveRole('x@tradestars.com.br', 'TEI', 'Líder')).toBe(UserRole.DEV);
    });
  });
});
