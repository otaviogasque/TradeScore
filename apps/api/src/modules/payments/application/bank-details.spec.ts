import { ForbiddenException } from '@nestjs/common';
import { bankChanges, describeBankChanges, isCollectionsLead } from '../domain/bank-details';
import { BankDetailsGuardService } from './bank-details-guard.service';
import { UpdatePaymentMethodUseCase } from './update-payment-method.use-case';
import { UpdatePaymentMethodBankDetailsUseCase } from './update-payment-method-bank-details.use-case';

const LIDER = { isSectorLead: true, department: 'Cobrança', status: 'ACTIVE' };
const DEV = { isSectorLead: false, department: 'T&D', status: 'ACTIVE' };

describe('dados bancários da forma de pagamento — só o líder da Cobrança', () => {
  describe('regra', () => {
    it('líder ativo da Cobrança pode; dev, admin, líder de outro setor e líder inativo não', () => {
      expect(isCollectionsLead(LIDER)).toBe(true);
      expect(isCollectionsLead(DEV)).toBe(false);
      expect(isCollectionsLead({ isSectorLead: true, department: 'Financeiro', status: 'ACTIVE' })).toBe(false);
      expect(isCollectionsLead({ ...LIDER, status: 'INACTIVE' })).toBe(false);
      expect(isCollectionsLead(null)).toBe(false);
    });

    it('só conta como mudança o campo enviado e diferente (o formulário reenvia os inalterados)', () => {
      const antes = { bankName: 'BIC', bankAccount: '123', bankAgency: null, pixKey: null };
      expect(bankChanges(antes, { bankName: 'BIC', bankAccount: '123' })).toEqual([]);
      expect(bankChanges(antes, { bankAccount: '999' })).toEqual([{ field: 'bankAccount', from: '123', to: '999' }]);
      expect(bankChanges(antes, { bankAccount: undefined })).toEqual([]);
    });

    it('o log diz o campo, o valor anterior e o novo', () => {
      expect(describeBankChanges('Bic Angola ', [{ field: 'bankAccount', from: '123', to: '999' }, { field: 'pixKey', from: '', to: 'x@y' }]))
        .toBe('Alterou os dados bancários da forma de pagamento "Bic Angola" — Conta: "123" → "999"; Chave PIX: "vazio" → "x@y"');
    });
  });

  describe('na API', () => {
    const forma = { id: 'pm-1', name: 'Bic Angola', bankName: 'BIC', bankAccount: '123', bankAgency: null, pixKey: null };
    let prisma: { user: { findUnique: jest.Mock } };
    let audit: { create: jest.Mock };
    let repo: { findById: jest.Mock; update: jest.Mock };
    let guard: BankDetailsGuardService;

    beforeEach(() => {
      prisma = { user: { findUnique: jest.fn() } };
      audit = { create: jest.fn().mockResolvedValue({}) };
      repo = { findById: jest.fn().mockResolvedValue(forma), update: jest.fn().mockImplementation((_id, d) => Promise.resolve({ ...forma, ...d })) };
      guard = new BankDetailsGuardService(prisma as any, audit as any);
    });

    it('dev que edita a forma sem mexer nos dados bancários: passa, sem log bancário', async () => {
      prisma.user.findUnique.mockResolvedValue(DEV);
      const uc = new UpdatePaymentMethodUseCase(repo as any, guard);
      await uc.execute('pm-1', { maxInstallments: 48, bankName: 'BIC', bankAccount: '123' }, 'dev-1');
      expect(repo.update).toHaveBeenCalled();
      expect(audit.create).not.toHaveBeenCalled();
    });

    it('dev tentando trocar a conta: 403 e nada é gravado', async () => {
      prisma.user.findUnique.mockResolvedValue(DEV);
      const uc = new UpdatePaymentMethodUseCase(repo as any, guard);
      await expect(uc.execute('pm-1', { bankAccount: '999' }, 'dev-1')).rejects.toThrow(ForbiddenException);
      expect(repo.update).not.toHaveBeenCalled();
    });

    it('líder da Cobrança troca a conta: grava só o que mudou e registra nos Logs', async () => {
      prisma.user.findUnique.mockResolvedValue(LIDER);
      const uc = new UpdatePaymentMethodBankDetailsUseCase(repo as any, guard);
      await uc.execute('pm-1', { bankAccount: '999', bankName: 'BIC' }, 'simone');
      expect(repo.update).toHaveBeenCalledWith('pm-1', { bankAccount: '999' });
      expect(audit.create).toHaveBeenCalledWith(expect.objectContaining({
        userId: 'simone', module: 'pagamentos', entityId: 'pm-1',
        details: expect.stringContaining('Conta: "123" → "999"'),
      }));
    });

    it('líder apagando um campo (string vazia) grava nulo', async () => {
      prisma.user.findUnique.mockResolvedValue(LIDER);
      const uc = new UpdatePaymentMethodBankDetailsUseCase(repo as any, guard);
      await uc.execute('pm-1', { bankName: '' }, 'simone');
      expect(repo.update).toHaveBeenCalledWith('pm-1', { bankName: null });
    });
  });
});
