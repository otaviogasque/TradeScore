import { assertCustomerNotBlacklisted, isBlacklisted } from './blacklist-rules';
import { InvalidOperationException } from '../../../shared/exceptions/app.exceptions';

describe('blacklist-rules', () => {
  describe('isBlacklisted', () => {
    it('é falso para cliente sem marca', () => {
      expect(isBlacklisted({ blacklistedAt: null })).toBe(false);
    });

    it('é falso para cliente ausente — a guarda nunca deve estourar por dado faltando', () => {
      expect(isBlacklisted(null)).toBe(false);
      expect(isBlacklisted(undefined)).toBe(false);
    });

    it('é verdadeiro com a data preenchida', () => {
      expect(isBlacklisted({ blacklistedAt: new Date() })).toBe(true);
    });
  });

  describe('assertCustomerNotBlacklisted', () => {
    it('deixa passar cliente sem marca', () => {
      expect(() => assertCustomerNotBlacklisted({ blacklistedAt: null })).not.toThrow();
    });

    it('recusa cliente marcado, com 422 (regra de negócio, não permissão)', () => {
      expect(() => assertCustomerNotBlacklisted({ blacklistedAt: new Date() }))
        .toThrow(InvalidOperationException);
    });

    it('inclui o motivo na mensagem — quem topa no erro não pode desmarcar e precisa saber o que dizer', () => {
      expect(() =>
        assertCustomerNotBlacklisted({
          blacklistedAt: new Date(),
          blacklistReason: 'cobrança suspensa por ação judicial',
        }),
      ).toThrow(/cobrança suspensa por ação judicial/);
    });

    it('descreve a ação recusada em vez de um "não permitido" genérico', () => {
      expect(() =>
        assertCustomerNotBlacklisted({ blacklistedAt: new Date() }, 'registrar negociação'),
      ).toThrow(/registrar negociação/);
    });

    it('não escreve parênteses vazios quando o motivo é só espaço em branco', () => {
      try {
        assertCustomerNotBlacklisted({ blacklistedAt: new Date(), blacklistReason: '   ' });
        fail('deveria ter lançado');
      } catch (e: any) {
        expect(e.getResponse().message).not.toContain('()');
      }
    });
  });
});
