import {
  assertBlocosValidos,
  assertSectionIdValido,
  proximaAncoraCriada,
} from './guide-content.rules';

/**
 * Este validador é a única coisa entre um payload errado e a página /docs quebrada
 * para todos os perfis — daí a cobertura por tipo de bloco.
 */
describe('guide-content.rules', () => {
  const paragrafo = (v = 'texto') => ({ t: 'paragrafo', texto: [{ t: 'texto', v }] });

  describe('assertSectionIdValido', () => {
    it('aceita a âncora que o guia gera', () => {
      expect(() => assertSectionIdValido('s1')).not.toThrow();
      expect(() => assertSectionIdValido('s14')).not.toThrow();
    });

    it('aceita a âncora de seção criada no sistema', () => {
      expect(() => assertSectionIdValido('c1')).not.toThrow();
      expect(() => assertSectionIdValido('c999')).not.toThrow();
    });

    it('recusa qualquer outra coisa', () => {
      for (const invalido of ['', 's', '14', 'secao4', 's123', '../s1', 's4;drop', 'c', 'c1000', 'x1']) {
        expect(() => assertSectionIdValido(invalido)).toThrow(/Seção inválida/);
      }
    });
  });

  describe('proximaAncoraCriada', () => {
    it('começa em c1', () => {
      expect(proximaAncoraCriada([])).toBe('c1');
    });

    it('continua do maior existente, sem reaproveitar buraco', () => {
      // Reaproveitar c2 apagado apontaria links antigos para conteúdo diferente.
      expect(proximaAncoraCriada(['c1', 'c3'])).toBe('c4');
    });

    it('ignora âncoras do template ao calcular', () => {
      expect(proximaAncoraCriada(['s1', 's14'])).toBe('c1');
    });
  });

  describe('assertBlocosValidos', () => {
    it('aceita uma seção com um parágrafo simples', () => {
      expect(() => assertBlocosValidos([paragrafo()])).not.toThrow();
    });

    it('recusa o que não é lista', () => {
      expect(() => assertBlocosValidos({} as any)).toThrow(/esperava uma lista/);
      expect(() => assertBlocosValidos(null as any)).toThrow(/esperava uma lista/);
    });

    it('recusa seção vazia — salvar sem bloco apagaria a seção da página', () => {
      expect(() => assertBlocosValidos([])).toThrow(/sem nenhum bloco/);
    });

    it('recusa tipo de bloco desconhecido', () => {
      expect(() => assertBlocosValidos([{ t: 'script' }])).toThrow(/tipo de bloco desconhecido/);
    });

    it('aponta o caminho do bloco com problema', () => {
      expect(() => assertBlocosValidos([paragrafo(), { t: 'paragrafo', texto: 'não é lista' }]))
        .toThrow(/blocos\[1\]\.texto/);
    });

    it('recusa trecho inline de tipo desconhecido', () => {
      expect(() => assertBlocosValidos([{ t: 'paragrafo', texto: [{ t: 'html', v: '<script>' }] }]))
        .toThrow(/tipo de trecho desconhecido/);
    });

    it('recusa trecho sem texto', () => {
      expect(() => assertBlocosValidos([{ t: 'paragrafo', texto: [{ t: 'texto' }] }]))
        .toThrow(/sem texto/);
    });

    it('recusa cor de etiqueta fora das seis do sistema', () => {
      expect(() => assertBlocosValidos([{ t: 'paragrafo', texto: [{ t: 'etiqueta', v: 'X', cor: 'rosa' }] }]))
        .toThrow(/cor de etiqueta inválida/);
    });

    it('recusa marca de permissão fora de C/L/X', () => {
      expect(() => assertBlocosValidos([{ t: 'paragrafo', texto: [{ t: 'marca', v: 'Z' }] }]))
        .toThrow(/marca de permissão inválida/);
    });

    it('valida o corpo de uma nota e recusa variante inventada', () => {
      expect(() => assertBlocosValidos([{ t: 'nota', variante: 'importante', rotulo: 'A', corpo: [paragrafo()] }]))
        .not.toThrow();
      expect(() => assertBlocosValidos([{ t: 'nota', variante: 'vermelha', rotulo: null, corpo: [paragrafo()] }]))
        .toThrow(/variante de nota inválida/);
      expect(() => assertBlocosValidos([{ t: 'nota', variante: 'dica', rotulo: null, corpo: [{ t: 'oops' }] }]))
        .toThrow(/corpo\[0\].*desconhecido/);
    });

    it('recusa notas aninhadas fundo demais', () => {
      const nota = (corpo: any[]) => ({ t: 'nota', variante: 'dica', rotulo: null, corpo });
      expect(() => assertBlocosValidos([nota([nota([nota([paragrafo()])])])]))
        .toThrow(/aninhadas demais/);
    });

    it('valida tabela e recusa linha que não é lista', () => {
      const tabela = {
        t: 'tabela',
        matriz: false,
        cabecalho: [[{ t: 'texto', v: 'A' }]],
        linhas: [[[{ t: 'texto', v: '1' }]]],
      };
      expect(() => assertBlocosValidos([tabela])).not.toThrow();
      expect(() => assertBlocosValidos([{ ...tabela, linhas: ['nope'] }])).toThrow(/linhas\[0\]/);
    });

    describe('figura', () => {
      const figura = (extra: any = {}) => ({
        t: 'figura',
        arquivo: 'fig-07.jpg',
        alt: 'uma tela',
        numero: '05',
        largura: 1600,
        altura: 900,
        legenda: [{ t: 'texto', v: 'A lista.' }],
        ...extra,
      });

      it('aceita a figura como o gerador a produz', () => {
        expect(() => assertBlocosValidos([figura()])).not.toThrow();
      });

      // A tela edita só a legenda; o nome do arquivo vem do gerador. Validar aqui
      // impede que um cliente com bug grave imagem quebrada ou aponte para fora
      // da pasta pública.
      it('recusa nome de arquivo fora do padrão, inclusive travessia de caminho', () => {
        for (const arquivo of ['fig-7.jpg', 'fig-07.png', '../../etc/passwd', 'https://x/y.jpg', '']) {
          expect(() => assertBlocosValidos([figura({ arquivo })])).toThrow(/nome de arquivo de figura/);
        }
      });

      it('recusa dimensão inválida', () => {
        expect(() => assertBlocosValidos([figura({ largura: 0 })])).toThrow(/largura de figura/);
        expect(() => assertBlocosValidos([figura({ altura: '900' })])).toThrow(/altura de figura/);
      });
    });

    it('recusa payload absurdo em tamanho', () => {
      const muitos = Array.from({ length: 201 }, () => paragrafo());
      expect(() => assertBlocosValidos(muitos)).toThrow(/mais de 200 blocos/);

      const trechoEnorme = [{ t: 'paragrafo', texto: [{ t: 'texto', v: 'x'.repeat(4001) }] }];
      expect(() => assertBlocosValidos(trechoEnorme)).toThrow(/4000 caracteres/);
    });

    it('valida acesso, passos, lista e caminhos', () => {
      expect(() => assertBlocosValidos([
        { t: 'acesso', rotulo: 'Quem acessa', perfis: [{ nome: 'Dev', tem: true }] },
        { t: 'passos', itens: [[{ t: 'texto', v: 'faça' }]] },
        { t: 'lista', ordenada: false, itens: [[{ t: 'texto', v: 'item' }]] },
        { t: 'caminhos', itens: [{ de: 'Criando', texto: [{ t: 'texto', v: 'vai por ali' }] }] },
        { t: 'subtitulo', texto: 'Um título' },
      ])).not.toThrow();

      expect(() => assertBlocosValidos([{ t: 'acesso', rotulo: 'x', perfis: [{ nome: 'Dev' }] }]))
        .toThrow(/perfil sem o campo tem/);
      expect(() => assertBlocosValidos([{ t: 'lista', itens: [] }]))
        .toThrow(/sem o campo ordenada/);
      expect(() => assertBlocosValidos([{ t: 'caminhos', itens: [{ texto: [] }] }]))
        .toThrow(/sem a origem/);
    });
  });
});
