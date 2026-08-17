'use client';

import { useEffect, useRef, useState } from 'react';
import { BookOpen, Check, Pencil, PencilOff, Plus, Sparkles } from 'lucide-react';
import { User } from '@/types';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { GUIA } from '../content/guia.content';
import { useGuiaEdicao } from '../hooks/useGuiaEdicao';
import { GuiaBlocos } from './GuiaBlocos';
import { GuiaEditorSecao } from './GuiaEditorSecao';
import { GuiaIndice } from './GuiaIndice';
import { GuiaNovaSecaoModal } from './GuiaNovaSecaoModal';
import { GuiaTexto } from './GuiaTexto';

/**
 * Guia de uso do sistema, na rota /docs.
 *
 * O conteúdo base vem de `content/guia.content.ts`, gerado a partir de
 * `docs/_build/guia.template.html` — a mesma fonte do guia em arquivo e do DOCX.
 * Nenhum texto do guia vive nesta tela.
 *
 * Em cima disso, seções corrigidas por ADMIN/DEV pela própria tela ficam no banco
 * e substituem a versão gerada, uma a uma (ver `useGuiaEdicao`).
 */
export function Guia({ currentUser }: { currentUser: User }) {
    const [secaoAtiva, setSecaoAtiva] = useState<string | null>(GUIA.secoes[0]?.id ?? null);
    const [modoEdicao, setModoEdicao] = useState(false);
    const [editando, setEditando] = useState<string | null>(null);
    const [criandoSecao, setCriandoSecao] = useState(false);
    const refs = useRef<Record<string, HTMLElement | null>>({});

    const { secoes, grupos, podeEditar, salvando, quantasEditadas, quantasCriadas, salvar, descartar, criar, renomear } =
        useGuiaEdicao(currentUser);

    const secaoEmEdicao = secoes.find((s) => s.id === editando) ?? null;
    /// Chave estável da lista de seções, para o scroll-spy reobservar quando uma
    /// seção criada no sistema chega (ou sai).
    const ancoras = secoes.map((s) => s.id).join(',');

    // Scroll-spy. root fica no padrão (viewport): o container que rola de fato é
    // o <main> do layout, e rolá-lo muda a interseção com a viewport do mesmo
    // jeito — não é preciso descobrir qual ancestral rola.
    //
    // rootMargin recorta uma faixa no terço superior da tela: sem isso, a seção
    // "ativa" seria a que ocupa mais pixels, e seções longas com figura grande
    // continuariam marcadas enquanto o leitor já lê a próxima.
    useEffect(() => {
        const observador = new IntersectionObserver(
            (entradas) => {
                const visiveis = entradas
                    .filter((e) => e.isIntersecting)
                    .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
                if (visiveis[0]) setSecaoAtiva(visiveis[0].target.id);
            },
            { rootMargin: '-80px 0px -70% 0px', threshold: 0 },
        );

        Object.values(refs.current).forEach((el) => el && observador.observe(el));
        return () => observador.disconnect();
        // Depende da LISTA de seções, não de []: as criadas no sistema só chegam
        // depois da busca ao banco, e com [] o observador nunca as observaria — elas
        // ficariam no índice sem nunca acender ao rolar.
    }, [ancoras]);

    const irPara = (id: string) => {
        refs.current[id]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };

    /**
     * O índice fica preso no topo (`sticky`) só enquanto couber inteiro na janela.
     *
     * Ele não tem rolagem própria — a única barra da tela é a da página. Em janela
     * baixa, um índice preso teria o rodapé cortado e inalcançável, porque elemento
     * sticky não anda com a rolagem. Nesse caso ele volta a ser um card comum, que
     * rola junto com o conteúdo: o leitor alcança o fim da lista rolando a página.
     */
    const [indicePreso, setIndicePreso] = useState(true);
    const indiceRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const medir = () => {
            const el = indiceRef.current;
            if (!el) return;
            const folga = podeEditar ? 64 : 24; // o mesmo top-16 / top-6 do sticky
            setIndicePreso(el.scrollHeight + folga + 16 <= window.innerHeight);
        };
        medir();
        window.addEventListener('resize', medir);
        return () => window.removeEventListener('resize', medir);
        // ancoras: uma seção criada muda a altura do índice.
    }, [podeEditar, ancoras]);

    return (
        <div className="min-h-screen bg-light-200 p-4 md:p-6 lg:p-8">
            {/* Ações de edição na MESMA faixa do sino de notificações, à esquerda
                dele: o layout ancora o sino em top-1 right-4 e ele mede 36px, então
                o cluster começa em right-[3.75rem] para não encostar.

                Antes ficava em top-14, pendurado abaixo do sino: mesmo sendo fixo e
                nunca mudando de coordenada, lia como um botão solto flutuando sobre o
                texto. Na faixa do topo ele fica claramente ancorado.

                z-40 (o sino é z-50): não se sobrepõem, mas manter abaixo garante que o
                modal de edição, também z-50, cubra este botão.

                Só aparece para ADMIN/DEV — mesmos papéis que PUT/DELETE
                /guide/sections aceita. Esconder o botão é conveniência; a barreira
                real é a rota. */}
            {podeEditar && (
                <div className="fixed right-[3.75rem] top-1 z-40 flex items-center gap-2">
                    {modoEdicao && (
                        <Button
                            variant="outline"
                            icon={Plus}
                            onClick={() => setCriandoSecao(true)}
                            disabled={salvando}
                            className="bg-white shadow-lg"
                            title="Criar uma seção nova no fim do guia"
                        >
                            Nova seção
                        </Button>
                    )}
                    {/* `primary` nos dois estados: é a ação primária desta tela, com o
                        mesmo peso de "Novo Inadimplente" e companhia. O que sinaliza o
                        modo é o rótulo e o ícone, não a cor — trocar para outline no
                        modo ligado faria o botão parecer secundário justo quando está
                        ativo. "Nova seção" fica outline ao lado, como as ações
                        secundárias das telas de listagem. */}
                    <Button
                        variant="primary"
                        icon={modoEdicao ? PencilOff : Pencil}
                        onClick={() => setModoEdicao(!modoEdicao)}
                        className="shadow-lg"
                        title={modoEdicao ? 'Sair do modo de edição' : 'Editar o texto do guia'}
                    >
                        {modoEdicao ? 'Sair da edição' : 'Editar'}
                    </Button>
                </div>
            )}

            {/* Cabeçalho */}
            <div className="mb-6">
                <div className="mb-3 flex flex-wrap items-center gap-3">
                    <BookOpen className="h-8 w-8 shrink-0 text-brand" />
                    <h1 className="text-heading-xl text-black">{GUIA.titulo}</h1>
                    <Badge variant="info">versão {GUIA.versao}</Badge>
                </div>
                <p className="max-w-3xl text-body-lg text-text-secondary">{GUIA.abertura}</p>
                <div className="mt-4 flex flex-wrap gap-2">
                    {GUIA.selos.map((selo) => (
                        <span
                            key={selo}
                            className="rounded-xs border border-light-400 bg-white px-3 py-1 text-caption text-text-secondary"
                        >
                            {selo}
                        </span>
                    ))}
                    {/* Quantas seções saem do banco em vez do template. Visível só a
                        quem edita: para o leitor comum a origem do texto é ruído. */}
                    {podeEditar && quantasEditadas > 0 && (
                        <span className="rounded-xs border border-status-blue bg-status-blue/10 px-3 py-1 text-caption text-black">
                            {quantasEditadas} {quantasEditadas === 1 ? 'seção editada' : 'seções editadas'} pelo sistema
                        </span>
                    )}
                    {podeEditar && quantasCriadas > 0 && (
                        <span className="rounded-xs border border-status-purple bg-status-purple/10 px-3 py-1 text-caption text-black">
                            {quantasCriadas} {quantasCriadas === 1 ? 'seção criada' : 'seções criadas'} no sistema
                        </span>
                    )}
                </div>
            </div>

            <div className="flex gap-6">
                {/* Conteúdo */}
                <div className="flex min-w-0 flex-1 flex-col gap-6">
                    {secoes.map((secao) => (
                        <section
                            key={secao.id}
                            id={secao.id}
                            ref={(el) => { refs.current[secao.id] = el; }}
                            // scroll-mt: sem isso o título encosta na borda de cima ao
                            // pular pelo índice, e parece que a seção começa cortada.
                            className="scroll-mt-6 rounded-sm border-2 border-light-400 bg-white p-4 md:p-6"
                        >
                            <div className="mb-4 flex flex-wrap items-baseline gap-3 border-b-2 border-light-400 pb-3">
                                <span className="font-mono text-title-md text-brand">{secao.numero}</span>
                                <h2 className="text-title-lg text-text-primary">{secao.titulo}</h2>

                                {/* Marcador de procedência: só para quem edita, e só
                                    quando a seção vem do banco. Diz quem mexeu, o que
                                    evita duas pessoas reescreverem a mesma coisa.

                                    Criada e corrigida são estados diferentes e o
                                    marcador distingue: numa criada, "descartar" APAGA a
                                    seção; numa corrigida, devolve o texto original. */}
                                {podeEditar && secao.criadaNoSistema && (
                                    <span
                                        className="inline-flex items-center gap-1 rounded-xs border border-status-purple bg-status-purple/10 px-2 py-0.5 text-caption text-black"
                                        title={`Criada por ${secao.edicao?.updatedBy?.name ?? 'alguém'} no sistema — não existe no guia original`}
                                    >
                                        <Sparkles className="h-3 w-3" />
                                        criada no sistema
                                    </span>
                                )}
                                {podeEditar && secao.edicao && !secao.criadaNoSistema && (
                                    <span
                                        className={`inline-flex items-center gap-1 rounded-xs border px-2 py-0.5 text-caption text-black ${
                                            secao.baseDefasada
                                                ? 'border-status-orange bg-status-orange/10'
                                                : 'border-status-blue bg-status-blue/10'
                                        }`}
                                        title={
                                            secao.baseDefasada
                                                ? `Editada sobre a versão ${secao.edicao.baseVersion}; o guia está na ${GUIA.versao}`
                                                : `Editada por ${secao.edicao.updatedBy?.name ?? 'alguém'} pelo sistema`
                                        }
                                    >
                                        <Check className="h-3 w-3" />
                                        {secao.baseDefasada
                                            ? `editada sobre a versão ${secao.edicao.baseVersion}`
                                            : 'editada pelo sistema'}
                                    </span>
                                )}

                                {modoEdicao && (
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        icon={Pencil}
                                        onClick={() => setEditando(secao.id)}
                                        className="ml-auto"
                                    >
                                        Editar seção
                                    </Button>
                                )}
                            </div>
                            <div className="flex flex-col gap-4">
                                <GuiaBlocos blocos={secao.blocos} />
                            </div>
                        </section>
                    ))}

                    <footer className="flex flex-col gap-2 rounded-sm border-2 border-light-400 bg-white p-4 md:p-6">
                        {GUIA.rodape.map((paragrafo, i) => (
                            <p key={i} className="text-body-md text-text-secondary">
                                <GuiaTexto trechos={paragrafo} />
                            </p>
                        ))}
                    </footer>
                </div>

                {/* Índice — só a partir de xl. Abaixo disso, o conteúdo precisa da
                    largura inteira para as figuras e as tabelas de 5 colunas. */}
                <aside className="hidden w-72 shrink-0 xl:block">
                    {/* Card sem área de rolagem própria: a única barra da tela é a da
                        página, igual ao card de conteúdo. Por isso não há `overflow` nem
                        `max-height` aqui — o índice tem a altura do próprio conteúdo.

                        O deslocamento do sticky depende de haver botão fixo no canto:
                        rolando, o índice sobe até este topo, e com top-6 ele passava POR
                        BAIXO do botão de edição, que roubava o clique do primeiro item.
                        top-16 (64px) deixa o card começar abaixo do cluster do topo, que
                        termina em 49px. */}
                    <div
                        ref={indiceRef}
                        className={`rounded-sm border-2 border-light-400 bg-white p-4 ${
                            indicePreso ? (podeEditar ? 'sticky top-16' : 'sticky top-6') : ''
                        }`}
                    >
                        <GuiaIndice
                            grupos={grupos}
                            secoes={secoes}
                            ativa={secaoAtiva}
                            onIr={irPara}
                        />
                    </div>
                </aside>
            </div>

            {secaoEmEdicao && (
                <GuiaEditorSecao
                    secao={secaoEmEdicao}
                    salvando={salvando}
                    onFechar={() => setEditando(null)}
                    onSalvar={(blocos) => salvar(secaoEmEdicao.id, blocos)}
                    onDescartar={() => descartar(secaoEmEdicao.id)}
                    onRenomear={(titulo) => renomear(secaoEmEdicao.id, titulo)}
                />
            )}

            {criandoSecao && (
                <GuiaNovaSecaoModal
                    grupos={grupos.map((g) => g.nome)}
                    salvando={salvando}
                    onFechar={() => setCriandoSecao(false)}
                    onCriar={async (titulo, grupo) => {
                        const id = await criar(titulo, grupo);
                        // Abre o editor da seção recém-criada: ela nasce com um
                        // parágrafo em branco, e deixar o autor procurá-la no fim da
                        // página seria um passo a mais sem motivo.
                        if (id) setEditando(id);
                        return id;
                    }}
                />
            )}
        </div>
    );
}
