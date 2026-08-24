'use client';

import Image from 'next/image';
import { AlertTriangle, Info, Lightbulb } from 'lucide-react';
import { Bloco, Figura, VarianteNota } from '../types/guia.types';
import { GuiaTexto } from './GuiaTexto';

/// Cada variante de nota tem um papel diferente na leitura, então cada uma tem
/// cor e ícone próprios. Laranja é a que mexe em dinheiro — o próprio guia diz
/// "leia as caixas laranja" na capa, então essa cor não pode mudar.
const NOTA: Record<VarianteNota, { borda: string; fundo: string; texto: string; icone: typeof Info }> = {
    importante: {
        borda: 'border-status-orange',
        fundo: 'bg-status-orange/10',
        texto: 'text-status-orange',
        icone: AlertTriangle,
    },
    dica: {
        borda: 'border-status-blue',
        fundo: 'bg-status-blue/10',
        texto: 'text-status-blue',
        icone: Lightbulb,
    },
    pendente: {
        borda: 'border-status-red',
        fundo: 'bg-status-red/10',
        texto: 'text-status-red',
        icone: Info,
    },
};

export function GuiaBlocos({ blocos }: { blocos: Bloco[] }) {
    return (
        <>
            {blocos.map((bloco, i) => (
                <GuiaBloco key={i} bloco={bloco} />
            ))}
        </>
    );
}

function GuiaBloco({ bloco }: { bloco: Bloco }) {
    switch (bloco.t) {
        // Linha de abertura da seção: um corpo maior, para dar o contexto antes
        // de o leitor decidir se a seção é a dele.
        case 'resumo':
            return (
                <p className="text-body-lg text-text-primary">
                    <GuiaTexto trechos={bloco.texto} />
                </p>
            );

        case 'paragrafo':
            return (
                <p className="text-body-md text-text-primary">
                    <GuiaTexto trechos={bloco.texto} />
                </p>
            );

        case 'subtitulo':
            return <h3 className="text-title-md text-text-primary pt-2">{bloco.texto}</h3>;

        // Quem acessa a tela. Só os perfis que TÊM acesso entram — listar quem não
        // tem faria o leitor conferir duas listas para descobrir se é o caso dele.
        case 'acesso':
            return (
                <div className="flex flex-wrap items-center gap-2">
                    <span className="text-label uppercase tracking-wide text-text-secondary">
                        {bloco.rotulo}
                    </span>
                    {bloco.perfis
                        .filter((perfil) => perfil.tem)
                        .map((perfil) => (
                            <span
                                key={perfil.nome}
                                className="rounded-xs border border-light-400 bg-light-200 px-2 py-0.5 text-caption text-text-primary"
                            >
                                {perfil.nome}
                            </span>
                        ))}
                </div>
            );

        case 'nota': {
            const estilo = NOTA[bloco.variante];
            const Icone = estilo.icone;
            return (
                <div className={`rounded-sm border-2 ${estilo.borda} ${estilo.fundo} p-4`}>
                    <div className="flex items-start gap-3">
                        <Icone className={`mt-0.5 h-5 w-5 shrink-0 ${estilo.texto}`} />
                        <div className="flex min-w-0 flex-col gap-2">
                            {bloco.rotulo && (
                                <p className={`text-label uppercase tracking-wide ${estilo.texto}`}>
                                    {bloco.rotulo}
                                </p>
                            )}
                            {/* Texto sempre PRETO sobre o fundo a 10%, como manda o
                                padrão das tags: a cor fica na borda, no ícone e no
                                rótulo. */}
                            <div className="flex flex-col gap-2 text-body-md text-black [&_p]:text-body-md">
                                <GuiaBlocos blocos={bloco.corpo} />
                            </div>
                        </div>
                    </div>
                </div>
            );
        }

        // Passo a passo numerado. O número em círculo de marca é o que separa
        // "faça nesta ordem" de uma lista qualquer de itens.
        case 'passos':
            return (
                <ol className="flex flex-col gap-3">
                    {bloco.itens.map((item, i) => (
                        <li key={i} className="flex items-start gap-3">
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand/10 text-body-md-semi text-brand">
                                {i + 1}
                            </span>
                            <span className="pt-0.5 text-body-md text-text-primary">
                                <GuiaTexto trechos={item} />
                            </span>
                        </li>
                    ))}
                </ol>
            );

        case 'lista':
            return (
                <ul className="flex flex-col gap-2">
                    {bloco.itens.map((item, i) => (
                        <li key={i} className="flex items-start gap-2 text-body-md text-text-primary">
                            <span className="shrink-0 text-text-secondary">
                                {bloco.ordenada ? `${i + 1}.` : '•'}
                            </span>
                            <span className="min-w-0">
                                <GuiaTexto trechos={item} />
                            </span>
                        </li>
                    ))}
                </ul>
            );

        // overflow-x-auto no contêiner, não na página: a tabela de permissões tem
        // 5 colunas e as de campos têm textos longos. Sem isso a página inteira
        // rolaria de lado no notebook.
        case 'tabela':
            return (
                <div className="overflow-x-auto rounded-sm border-2 border-light-400">
                    <table className="w-full border-collapse">
                        <thead>
                            <tr className="bg-light-200">
                                {bloco.cabecalho.map((celula, i) => (
                                    <th
                                        key={i}
                                        className={`border-b border-light-400 px-4 py-3 text-label uppercase tracking-wide text-text-secondary ${
                                            // Na matriz de permissões só a primeira
                                            // coluna é texto; as outras são marcas, que
                                            // leem melhor centralizadas.
                                            bloco.matriz && i > 0 ? 'text-center' : 'text-left'
                                        }`}
                                    >
                                        <GuiaTexto trechos={celula} />
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-light-400">
                            {bloco.linhas.map((linha, i) => (
                                <tr key={i} className="align-top">
                                    {linha.map((celula, j) => (
                                        <td
                                            key={j}
                                            className={`px-4 py-3 text-body-md text-text-primary ${
                                                bloco.matriz && j > 0 ? 'text-center whitespace-nowrap' : ''
                                            }`}
                                        >
                                            <GuiaTexto trechos={celula} />
                                        </td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            );

        // Os três caminhos que levam à mesma tela. Cada um é um cartão com a
        // origem em destaque, porque a pergunta do leitor é "de onde eu venho".
        case 'caminhos':
            return (
                <div className="flex flex-col gap-3">
                    {bloco.itens.map((item, i) => (
                        <div
                            key={i}
                            className="flex flex-col gap-1 rounded-sm border border-light-400 bg-light-300 p-4 sm:flex-row sm:gap-4"
                        >
                            <span className="shrink-0 text-label uppercase tracking-wide text-brand sm:w-32 sm:pt-1">
                                {item.de}
                            </span>
                            <p className="min-w-0 text-body-md text-text-primary">
                                <GuiaTexto trechos={item.texto} />
                            </p>
                        </div>
                    ))}
                </div>
            );

        case 'figura':
            return <GuiaFigura figura={bloco} />;

        default:
            return null;
    }
}

function GuiaFigura({ figura }: { figura: Figura }) {
    return (
        <figure className="flex flex-col gap-2">
            <div className="overflow-hidden rounded-sm border-2 border-light-400 bg-light-200">
                {/* width/height reais do arquivo + h-auto: reserva a proporção certa e
                    a página não pula conforme as 38 telas carregam.
                    Sem `priority` de propósito — carregar 38 imagens adiantado brigaria
                    com a tela que o leitor está vendo.

                    unoptimized: o otimizador do Next busca o arquivo pelo servidor, e
                    essa busca interna não leva o cookie de sessão — o middleware
                    (proxy.ts) a manda para /login e o otimizador devolve 400 em TODAS as
                    figuras. Sem otimizar, o próprio navegador pede o arquivo com o
                    cookie e passa. Não se perde quase nada: as telas já saem do gerador
                    a 1600px em JPEG qualidade 82. E a alternativa — abrir /guia no
                    middleware — deixaria as telas do sistema legíveis sem login. */}
                <Image
                    src={`/guia/${figura.arquivo}`}
                    alt={figura.alt}
                    width={figura.largura}
                    height={figura.altura}
                    className="h-auto w-full"
                    unoptimized
                />
            </div>
            <figcaption className="text-body-md text-text-secondary">
                <span className="text-body-md-semi text-brand">Figura {figura.numero} — </span>
                <GuiaTexto trechos={figura.legenda} />
            </figcaption>
        </figure>
    );
}
