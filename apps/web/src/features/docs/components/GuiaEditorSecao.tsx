'use client';

import { useState } from 'react';
import { Plus, RotateCcw, Save, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { GUIA } from '../content/guia.content';
import { Bloco, Inline } from '../types/guia.types';
import { analisar, formatar, LEGENDA_MARCACAO } from '../lib/texto-editavel';
import { SecaoExibida } from '../hooks/useGuiaEdicao';

interface GuiaEditorSecaoProps {
    secao: SecaoExibida;
    salvando: boolean;
    onFechar: () => void;
    onSalvar: (blocos: Bloco[]) => Promise<boolean>;
    onDescartar: () => Promise<boolean>;
    onRenomear: (titulo: string) => Promise<boolean>;
}

/// Blocos que podem ser acrescentados pela tela, com o esqueleto de cada um.
/// Figura fica fora: acrescentar tela é capturar print, o que sai do template.
const BLOCOS_NOVOS: { rotulo: string; criar: () => Bloco }[] = [
    { rotulo: 'Parágrafo', criar: () => ({ t: 'paragrafo', texto: [{ t: 'texto', v: '' }] }) },
    { rotulo: 'Subtítulo', criar: () => ({ t: 'subtitulo', texto: '' }) },
    { rotulo: 'Lista', criar: () => ({ t: 'lista', ordenada: false, itens: [[{ t: 'texto', v: '' }]] }) },
    { rotulo: 'Passo a passo', criar: () => ({ t: 'passos', itens: [[{ t: 'texto', v: '' }]] }) },
    {
        rotulo: 'Caixa de destaque',
        criar: () => ({
            t: 'nota',
            variante: 'importante',
            rotulo: '',
            corpo: [{ t: 'paragrafo', texto: [{ t: 'texto', v: '' }] }],
        }),
    },
    {
        rotulo: 'Tabela',
        criar: () => ({
            t: 'tabela',
            matriz: false,
            cabecalho: [[{ t: 'texto', v: '' }], [{ t: 'texto', v: '' }]],
            linhas: [[[{ t: 'texto', v: '' }], [{ t: 'texto', v: '' }]]],
        }),
    },
];

/// Rótulo de cada tipo de bloco, para o autor saber o que está mexendo. O tipo
/// cru ('paragrafo', 'rolo') não diz nada a quem só quer corrigir uma frase.
const NOME_DO_BLOCO: Record<Bloco['t'], string> = {
    resumo: 'Abertura da seção',
    paragrafo: 'Parágrafo',
    subtitulo: 'Subtítulo',
    acesso: 'Quem acessa',
    nota: 'Caixa de destaque',
    passos: 'Passo a passo',
    lista: 'Lista',
    tabela: 'Tabela',
    caminhos: 'Caminhos',
    figura: 'Legenda da figura',
};

/**
 * Edita uma seção do guia: o texto dos blocos, mais acrescentar e remover blocos
 * no fim. NÃO reordena e não troca figuras — figura nova é print novo, o que
 * continua saindo do template.
 *
 * Modelo de edição: cada trecho de texto vira uma linha com marcação mínima
 * (ver `lib/texto-editavel.ts`). A conversão de ida e volta é conferida contra o
 * conteúdo real por `scripts/conferir-ida-e-volta.mjs`.
 *
 * Numa seção criada pelo sistema o título também é editável e o botão de descarte
 * apaga a seção; numa seção do template o título vem do gerado e o descarte só
 * devolve o texto original.
 */
export function GuiaEditorSecao({
    secao, salvando, onFechar, onSalvar, onDescartar, onRenomear,
}: GuiaEditorSecaoProps) {
    // Cópia profunda: enquanto o autor edita, a página atrás continua mostrando o
    // texto publicado. Cancelar não deixa rastro.
    const [blocos, setBlocos] = useState<Bloco[]>(() => JSON.parse(JSON.stringify(secao.blocos)));
    const [confirmandoDescarte, setConfirmandoDescarte] = useState(false);
    const [titulo, setTitulo] = useState(secao.titulo);

    /// Troca um bloco pelo índice, inclusive dentro do corpo de uma nota.
    const trocar = (caminho: number[], novo: Bloco) => {
        setBlocos((atual) => {
            const copia: Bloco[] = JSON.parse(JSON.stringify(atual));
            let lista = copia;
            for (const i of caminho.slice(0, -1)) {
                const pai = lista[i];
                if (pai.t !== 'nota') return atual;
                lista = pai.corpo;
            }
            lista[caminho[caminho.length - 1]] = novo;
            return copia;
        });
    };

    /// Acrescenta ou remove bloco no nível raiz da seção. Dentro de uma nota o
    /// corpo é fixo — nota com estrutura variável viraria um editor dentro do editor.
    const acrescentar = (criar: () => Bloco) => setBlocos((atual) => [...atual, criar()]);
    const remover = (indice: number) => setBlocos((atual) => atual.filter((_, i) => i !== indice));

    const salvar = async () => {
        // Renomear é rota própria (só vale para seção criada), então vai antes de
        // salvar os blocos e só quando o título mudou de fato.
        if (secao.criadaNoSistema && titulo.trim() && titulo.trim() !== secao.titulo) {
            if (!(await onRenomear(titulo.trim()))) return;
        }
        if (await onSalvar(blocos)) onFechar();
    };

    const descartar = async () => {
        if (await onDescartar()) onFechar();
    };

    return (
        <div
            className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4"
            onMouseDown={(e) => { if (e.target === e.currentTarget && !salvando) onFechar(); }}
        >
            <div className="my-8 w-full max-w-4xl rounded-sm bg-white shadow-xl">
                {/* Cabeçalho fixo: a seção 11 tem 40 blocos, e sem isso o autor
                    perde de vista onde está e como salvar. */}
                <div className="sticky top-0 z-10 flex items-start justify-between gap-4 rounded-t-sm border-b-2 border-light-400 bg-white p-6">
                    <div className="min-w-0">
                        <p className="text-label uppercase tracking-wide text-text-secondary">
                            {secao.criadaNoSistema ? 'Editando a seção criada no sistema' : 'Editando a seção'}
                        </p>
                        {/* Título editável só na seção criada aqui: na do template ele
                            vem do gerado, e permitir mexer criaria duas fontes. */}
                        {secao.criadaNoSistema ? (
                            <div className="flex items-center gap-2">
                                <span className="font-mono text-title-md text-brand">{secao.numero}</span>
                                <input
                                    value={titulo}
                                    onChange={(e) => setTitulo(e.target.value)}
                                    className="min-w-0 flex-1 rounded-sm border border-light-400 px-3 py-1 text-title-lg text-text-primary"
                                    placeholder="Título da seção"
                                />
                            </div>
                        ) : (
                            <h2 className="text-title-lg text-text-primary">
                                <span className="font-mono text-brand">{secao.numero}</span> {secao.titulo}
                            </h2>
                        )}
                    </div>
                    <button
                        onClick={onFechar}
                        disabled={salvando}
                        className="rounded-sm p-2 text-text-secondary transition-colors hover:bg-light-200 disabled:opacity-50"
                        title="Fechar sem salvar"
                    >
                        <X className="h-5 w-5" />
                    </button>
                </div>

                <div className="flex flex-col gap-4 p-6">
                    {/* A marcação é curta, mas não é adivinhável. A legenda fica na
                        tela em vez de num tooltip: quem edita consulta enquanto digita. */}
                    <div className="rounded-sm border border-light-400 bg-light-300 p-4">
                        <p className="mb-2 text-label uppercase tracking-wide text-text-secondary">
                            Como formatar
                        </p>
                        <div className="flex flex-wrap gap-x-6 gap-y-1">
                            {LEGENDA_MARCACAO.map((item) => (
                                <span key={item.sintaxe} className="text-body-md text-text-primary">
                                    <code className="rounded-xs bg-white px-1.5 py-0.5 font-mono text-body-md">
                                        {item.sintaxe}
                                    </code>{' '}
                                    <span className="text-text-secondary">{item.significa}</span>
                                </span>
                            ))}
                        </div>
                    </div>

                    {secao.baseDefasada && (
                        <div className="rounded-sm border-2 border-status-orange bg-status-orange/10 p-4">
                            <p className="text-black">
                                Esta seção foi editada sobre a <strong>versão {secao.edicao?.baseVersion}</strong> do
                                guia, e o guia agora está na <strong>versão {GUIA.versao}</strong>. Se o template
                                ganhou blocos nesse meio, eles não aparecem aqui — descartar a edição traz o
                                texto atual do template de volta.
                            </p>
                        </div>
                    )}

                    {blocos.map((bloco, i) => (
                        <EditorBloco
                            key={i}
                            bloco={bloco}
                            caminho={[i]}
                            onTrocar={trocar}
                            // Não deixa apagar o último: seção sem bloco não renderiza
                            // nada, e o backend recusaria salvar de todo jeito.
                            onRemover={blocos.length > 1 ? () => remover(i) : undefined}
                        />
                    ))}

                    <div className="rounded-sm border border-dashed border-light-400 p-4">
                        <p className="mb-2 text-label uppercase tracking-wide text-text-secondary">
                            Acrescentar bloco no fim
                        </p>
                        <div className="flex flex-wrap gap-2">
                            {BLOCOS_NOVOS.map((tipo) => (
                                <Button
                                    key={tipo.rotulo}
                                    variant="outline"
                                    size="sm"
                                    icon={Plus}
                                    onClick={() => acrescentar(tipo.criar)}
                                >
                                    {tipo.rotulo}
                                </Button>
                            ))}
                        </div>
                        <p className="mt-2 text-caption text-text-secondary">
                            Figura não entra por aqui: acrescentar tela é capturar print, o que
                            continua saindo do template.
                        </p>
                    </div>
                </div>

                <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-3 rounded-b-sm border-t-2 border-light-400 bg-white p-6">
                    {/* Descartar só existe se há edição salva — em seção intocada o
                        botão não teria o que descartar. Numa seção criada aqui, este
                        mesmo botão APAGA a seção — é o único jeito de removê-la. */}
                    {secao.edicao ? (
                        confirmandoDescarte ? (
                            <div className="flex items-center gap-2">
                                <span className="text-body-md text-text-primary">
                                    {secao.criadaNoSistema
                                        ? 'Apagar esta seção do guia? Isto não pode ser desfeito.'
                                        : 'Descartar e voltar ao texto original?'}
                                </span>
                                <Button variant="danger" size="sm" onClick={descartar} disabled={salvando}>
                                    {secao.criadaNoSistema ? 'Apagar' : 'Descartar'}
                                </Button>
                                <Button variant="outline" size="sm" onClick={() => setConfirmandoDescarte(false)} disabled={salvando}>
                                    Não
                                </Button>
                            </div>
                        ) : (
                            <Button
                                variant="outline"
                                icon={RotateCcw}
                                onClick={() => setConfirmandoDescarte(true)}
                                disabled={salvando}
                            >
                                {secao.criadaNoSistema ? 'Apagar seção' : 'Descartar edição'}
                            </Button>
                        )
                    ) : (
                        <span />
                    )}

                    <div className="flex gap-3">
                        <Button variant="outline" icon={X} onClick={onFechar} disabled={salvando}>
                            Cancelar
                        </Button>
                        <Button variant="primary" icon={Save} onClick={salvar} disabled={salvando}>
                            {salvando ? 'Salvando...' : 'Salvar seção'}
                        </Button>
                    </div>
                </div>
            </div>
        </div>
    );
}

// ─── Blocos ─────────────────────────────────────────────────────────────────

interface EditorBlocoProps {
    bloco: Bloco;
    caminho: number[];
    onTrocar: (caminho: number[], novo: Bloco) => void;
    /// Ausente quando o bloco não pode ser removido (dentro de nota, ou último da seção).
    onRemover?: () => void;
}

function EditorBloco({ bloco, caminho, onTrocar, onRemover }: EditorBlocoProps) {
    const trocarEste = (novo: Bloco) => onTrocar(caminho, novo);

    return (
        <div className="rounded-sm border border-light-400 p-4">
            <div className="mb-2 flex items-center justify-between gap-2">
                <p className="text-label uppercase tracking-wide text-text-secondary">
                    {NOME_DO_BLOCO[bloco.t]}
                </p>
                {onRemover && (
                    <button
                        onClick={onRemover}
                        className="rounded-sm p-1 text-text-secondary transition-colors hover:bg-status-red/10 hover:text-status-red"
                        title="Remover este bloco"
                    >
                        <Trash2 className="h-4 w-4" />
                    </button>
                )}
            </div>

            {(bloco.t === 'resumo' || bloco.t === 'paragrafo') && (
                <CampoTexto
                    valor={bloco.texto}
                    onChange={(texto) => trocarEste({ ...bloco, texto })}
                />
            )}

            {bloco.t === 'subtitulo' && (
                <input
                    value={bloco.texto}
                    onChange={(e) => trocarEste({ ...bloco, texto: e.target.value })}
                    className="w-full rounded-sm border border-light-400 px-3 py-2 text-body-md text-text-primary"
                />
            )}

            {bloco.t === 'figura' && (
                <>
                    {/* Arquivo, número e texto alternativo não são editáveis: trocar
                        a tela é recapturar o print, o que sai do template. */}
                    <p className="mb-2 text-caption text-text-secondary">
                        Figura {bloco.numero} · {bloco.arquivo} — a imagem só muda pelo template
                    </p>
                    <CampoTexto
                        valor={bloco.legenda}
                        onChange={(legenda) => trocarEste({ ...bloco, legenda })}
                    />
                </>
            )}

            {(bloco.t === 'passos' || bloco.t === 'lista') && (
                <div className="flex flex-col gap-2">
                    {bloco.itens.map((item, i) => (
                        <div key={i} className="flex items-start gap-2">
                            <span className="w-6 shrink-0 pt-2 text-caption text-text-secondary">
                                {bloco.t === 'passos' || bloco.ordenada ? `${i + 1}.` : '•'}
                            </span>
                            <CampoTexto
                                valor={item}
                                onChange={(novo) => {
                                    const itens = bloco.itens.map((it, j) => (j === i ? novo : it));
                                    trocarEste({ ...bloco, itens });
                                }}
                            />
                        </div>
                    ))}
                </div>
            )}

            {bloco.t === 'caminhos' && (
                <div className="flex flex-col gap-3">
                    {bloco.itens.map((item, i) => (
                        <div key={i} className="flex flex-col gap-2 sm:flex-row">
                            <input
                                value={item.de}
                                onChange={(e) => {
                                    const itens = bloco.itens.map((it, j) => (j === i ? { ...it, de: e.target.value } : it));
                                    trocarEste({ ...bloco, itens });
                                }}
                                className="w-full shrink-0 rounded-sm border border-light-400 px-3 py-2 text-body-md sm:w-40"
                                placeholder="Origem"
                            />
                            <CampoTexto
                                valor={item.texto}
                                onChange={(texto) => {
                                    const itens = bloco.itens.map((it, j) => (j === i ? { ...it, texto } : it));
                                    trocarEste({ ...bloco, itens });
                                }}
                            />
                        </div>
                    ))}
                </div>
            )}

            {bloco.t === 'acesso' && (
                <div className="flex flex-col gap-3">
                    <input
                        value={bloco.rotulo}
                        onChange={(e) => trocarEste({ ...bloco, rotulo: e.target.value })}
                        className="w-full rounded-sm border border-light-400 px-3 py-2 text-body-md sm:w-60"
                        placeholder="Rótulo (ex.: Quem acessa)"
                    />
                    <div className="flex flex-wrap gap-4">
                        {bloco.perfis.map((perfil, i) => (
                            <label key={perfil.nome} className="flex cursor-pointer items-center gap-2">
                                <input
                                    type="checkbox"
                                    checked={perfil.tem}
                                    onChange={(e) => {
                                        const perfis = bloco.perfis.map((p, j) =>
                                            j === i ? { ...p, tem: e.target.checked } : p,
                                        );
                                        trocarEste({ ...bloco, perfis });
                                    }}
                                    className="h-4 w-4 cursor-pointer accent-[#0066ff]"
                                />
                                <span className="text-body-md text-text-primary">{perfil.nome}</span>
                            </label>
                        ))}
                    </div>
                </div>
            )}

            {bloco.t === 'tabela' && <EditorTabela bloco={bloco} onTrocar={trocarEste} />}

            {bloco.t === 'nota' && (
                <div className="flex flex-col gap-3">
                    <input
                        value={bloco.rotulo ?? ''}
                        onChange={(e) => trocarEste({ ...bloco, rotulo: e.target.value || null })}
                        className="w-full rounded-sm border border-light-400 px-3 py-2 text-body-md"
                        placeholder="Rótulo da caixa (opcional)"
                    />
                    {bloco.corpo.map((filho, i) => (
                        <EditorBloco
                            key={i}
                            bloco={filho}
                            caminho={[...caminho, i]}
                            onTrocar={onTrocar}
                        />
                    ))}
                </div>
            )}
        </div>
    );
}

function EditorTabela({
    bloco,
    onTrocar,
}: {
    bloco: Extract<Bloco, { t: 'tabela' }>;
    onTrocar: (novo: Bloco) => void;
}) {
    return (
        // A matriz de permissões tem 5 colunas por 27 linhas — sem rolagem própria
        // o modal inteiro rolaria de lado.
        <div className="overflow-x-auto">
            <table className="w-full border-collapse">
                <thead>
                    <tr>
                        {bloco.cabecalho.map((celula, i) => (
                            <th key={i} className="p-1 align-top">
                                <CampoTexto
                                    valor={celula}
                                    linhas={1}
                                    onChange={(novo) => {
                                        const cabecalho = bloco.cabecalho.map((c, j) => (j === i ? novo : c));
                                        onTrocar({ ...bloco, cabecalho });
                                    }}
                                />
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {bloco.linhas.map((linha, i) => (
                        <tr key={i}>
                            {linha.map((celula, j) => (
                                <td key={j} className="p-1 align-top">
                                    <CampoTexto
                                        valor={celula}
                                        linhas={1}
                                        onChange={(novo) => {
                                            const linhas = bloco.linhas.map((l, li) =>
                                                li === i ? l.map((c, ci) => (ci === j ? novo : c)) : l,
                                            );
                                            onTrocar({ ...bloco, linhas });
                                        }}
                                    />
                                </td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

/**
 * Caixa de texto de um trecho inline.
 *
 * Guarda o texto DIGITADO em estado local e só converte para blocos ao sair do
 * campo. Sem isso, converter a cada tecla faria a marcação pela metade
 * ("**negri") virar texto comum e o cursor saltar no meio da digitação.
 */
function CampoTexto({
    valor,
    onChange,
    linhas = 2,
}: {
    valor: Inline[];
    onChange: (novo: Inline[]) => void;
    linhas?: number;
}) {
    const [rascunho, setRascunho] = useState<string | null>(null);
    const texto = rascunho ?? formatar(valor);

    return (
        <textarea
            value={texto}
            rows={linhas}
            onChange={(e) => setRascunho(e.target.value)}
            onBlur={() => {
                if (rascunho !== null) {
                    onChange(analisar(rascunho));
                    setRascunho(null);
                }
            }}
            className="w-full resize-y rounded-sm border border-light-400 px-3 py-2 font-mono text-body-md text-text-primary"
            spellCheck
        />
    );
}
