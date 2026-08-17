'use client';

import { useEffect, useRef, useState } from 'react';
import { BookOpen, EyeOff } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { GUIA } from '../content/guia.content';
import { GuiaBlocos } from './GuiaBlocos';
import { GuiaIndice } from './GuiaIndice';
import { GuiaTexto } from './GuiaTexto';

/**
 * Guia de uso do sistema, na rota /docs.
 *
 * O conteúdo vem de `content/guia.content.ts`, gerado a partir de
 * `docs/_build/guia.template.html` — a mesma fonte do guia em arquivo e do DOCX.
 * Esta tela é só apresentação: nenhum texto do guia vive aqui.
 */
export function Guia() {
    const [secaoAtiva, setSecaoAtiva] = useState<string | null>(GUIA.secoes[0]?.id ?? null);
    const refs = useRef<Record<string, HTMLElement | null>>({});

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
    }, []);

    const irPara = (id: string) => {
        refs.current[id]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };

    return (
        <div className="min-h-screen bg-light-200 p-4 md:p-6 lg:p-8">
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
                </div>
            </div>

            {/* Esta rota ainda não está no menu — quem chega aqui chegou pelo
                endereço. O aviso evita a conclusão errada de que o guia já foi
                divulgado à equipe. Remover quando entrar na barra lateral. */}
            <div className="mb-6 flex items-start gap-3 rounded-sm border-2 border-status-orange bg-status-orange/10 p-4">
                <EyeOff className="mt-0.5 h-5 w-5 shrink-0 text-status-orange" />
                <div>
                    <p className="text-black">Página ainda não divulgada</p>
                    <p className="mt-1 text-body-md text-black">
                        O guia não aparece no menu lateral: só chega aqui quem tem o endereço. Antes
                        de divulgar, vale conferir se as telas continuam iguais ao sistema.
                    </p>
                </div>
            </div>

            <div className="flex gap-6">
                {/* Conteúdo */}
                <div className="flex min-w-0 flex-1 flex-col gap-6">
                    {GUIA.secoes.map((secao) => (
                        <section
                            key={secao.id}
                            id={secao.id}
                            ref={(el) => { refs.current[secao.id] = el; }}
                            // scroll-mt: sem isso o título encosta na borda de cima ao
                            // pular pelo índice, e parece que a seção começa cortada.
                            className="scroll-mt-6 rounded-sm border-2 border-light-400 bg-white p-4 md:p-6"
                        >
                            <div className="mb-4 flex items-baseline gap-3 border-b-2 border-light-400 pb-3">
                                <span className="font-mono text-title-md text-brand">{secao.numero}</span>
                                <h2 className="text-title-lg text-text-primary">{secao.titulo}</h2>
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
                    <div className="sticky top-6 max-h-[calc(100vh-3rem)] overflow-y-auto rounded-sm border-2 border-light-400 bg-white p-4">
                        <GuiaIndice
                            grupos={GUIA.grupos}
                            secoes={GUIA.secoes}
                            ativa={secaoAtiva}
                            onIr={irPara}
                        />
                    </div>
                </aside>
            </div>
        </div>
    );
}
