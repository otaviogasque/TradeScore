import { repairMojibake, repairMojibakeIfNeeded } from './csv-inadimplentes.adapter';

/**
 * Há duas origens de CSV, com codificações diferentes: o export do Excel, que
 * chega com a corrupção CP1252-lido-como-CP850, e o do `bq query`, que chega em
 * UTF-8 correto. O reparo era aplicado sempre — e no segundo caso fazia o
 * caminho inverso, trocando 'ã' por 'Æ' e 'é' por '‚' em 89 mil nomes de
 * cliente.
 *
 * O fixture corrompido é DERIVADO do texto limpo, invertendo a própria tabela
 * do adapter, em vez de digitado à mão: uma corrupção inventada testaria um
 * caminho que a origem real não produz (foi o erro da primeira versão deste
 * teste).
 */
const inverso = new Map<string, string>();
for (let cp = 0x80; cp <= 0x2600; cp++) {
  const ch = String.fromCodePoint(cp);
  const out = repairMojibake(ch);
  if (out !== ch && out.length === 1 && !inverso.has(out)) inverso.set(out, ch);
}
const corromper = (s: string) => [...s].map((c) => inverso.get(c) ?? c).join('');

const DOCUMENTO_LIMPO = [
  'id,real_id,cliente,descricao,forma_recebimento',
  '1,a1,João da Conceição,Curso de Ação,cartão de crédito',
  '2,a2,Antônio Müller,Órgão de Cobrança,à vista',
  '3,a3,Limber José villarroel,Livro Jacsson,boleto',
  '4,a4,DIEGO CORREA FRANCO DOMINGUES,Sinais Alvos e Gatilhos,pix',
].join('\n');

describe('repairMojibakeIfNeeded', () => {
  // A decisão é tomada sobre o arquivo inteiro (é assim que o adapter chama),
  // não palavra por palavra: é o volume de acentos que dá o sinal.
  it('repara o documento corrompido por inteiro', () => {
    const corrompido = corromper(DOCUMENTO_LIMPO);

    expect(corrompido).not.toBe(DOCUMENTO_LIMPO);
    expect(repairMojibakeIfNeeded(corrompido)).toBe(DOCUMENTO_LIMPO);
  });

  it('preserva o documento que já está em UTF-8 correto', () => {
    expect(repairMojibakeIfNeeded(DOCUMENTO_LIMPO)).toBe(DOCUMENTO_LIMPO);
  });

  it('é idempotente: aplicar duas vezes não degrada', () => {
    expect(repairMojibakeIfNeeded(repairMojibakeIfNeeded(DOCUMENTO_LIMPO))).toBe(
      DOCUMENTO_LIMPO,
    );
    const corrompido = corromper(DOCUMENTO_LIMPO);
    const umaVez = repairMojibakeIfNeeded(corrompido);
    expect(repairMojibakeIfNeeded(umaVez)).toBe(umaVez);
  });

  it.each([
    'cartão de crédito',
    'João da Conceição',
    'Antônio',
    'Ângela',
    'Órgão',
    'Müller',
    'Iñaki',
    'Limber José villarroel',
    'ÁGUA DOCE LTDA',
  ])('não corrompe %s quando já está correto', (palavra) => {
    expect(repairMojibakeIfNeeded(palavra)).toBe(palavra);
  });

  it.each([
    ['cartão de crédito', 'minúsculas acentuadas'],
    ['João da Conceição', 'nome próprio com til e cedilha'],
    ['Antônio Müller', 'circunflexo e trema'],
    ['Limber José villarroel', 'acento no meio de nome'],
  ])('repara "%s" (%s)', (limpo) => {
    expect(repairMojibakeIfNeeded(corromper(limpo))).toBe(limpo);
  });

  it('preserva texto sem nenhum acento', () => {
    const semAcento = 'DIEGO CORREA FRANCO DOMINGUES | boleto | 24';

    expect(repairMojibakeIfNeeded(semAcento)).toBe(semAcento);
  });

  it('preserva ASCII puro, incluindo pontuação e números', () => {
    const ascii = 'id,real_id,2026-09-18,valor_cents=1250,"a,b"';

    expect(repairMojibakeIfNeeded(ascii)).toBe(ascii);
  });

  // Limitação conhecida e aceitável: uma string curta e isolada pode ser
  // ambígua ("Ó vista" contra "à vista" — as duas formas são estruturalmente
  // plausíveis, e só o vocabulário desempata). No arquivo real esse token vem
  // cercado de milhares de acentos que decidem a questão, como o primeiro teste
  // demonstra.
  it('decide pelo conjunto, não por um token ambíguo isolado', () => {
    const documentoComTokenAmbiguo = corromper(DOCUMENTO_LIMPO);

    expect(repairMojibakeIfNeeded(documentoComTokenAmbiguo)).toContain('à vista');
  });
});
