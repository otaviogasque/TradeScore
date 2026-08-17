'use client';

import { GrupoIndice, SecaoGuia } from '../types/guia.types';

interface GuiaIndiceProps {
    grupos: GrupoIndice[];
    secoes: SecaoGuia[];
    /// Id da seção em leitura, resolvido pelo scroll-spy do componente de cima.
    ativa: string | null;
    onIr: (id: string) => void;
}

/**
 * Índice do guia. Fica à DIREITA, e não à esquerda: o sistema já tem a barra
 * lateral escura na esquerda, e um segundo trilho vertical do mesmo lado leria
 * como submenu dela.
 */
export function GuiaIndice({ grupos, secoes, ativa, onIr }: GuiaIndiceProps) {
    const porId = new Map(secoes.map((s) => [s.id, s]));

    return (
        // gap-3 entre grupos e py-1 nos itens: o índice não tem rolagem própria (só a
        // da página rola), então cada pixel economizado aqui é uma seção a mais que
        // cabe na janela antes de o rodapé do índice sair da tela.
        <nav aria-label="Índice do guia" className="flex flex-col gap-3">
            {grupos.map((grupo) => (
                <div key={grupo.nome} className="flex flex-col gap-0.5">
                    <p className="px-2 text-label uppercase tracking-wide text-text-secondary">
                        {grupo.nome}
                    </p>
                    {grupo.secoes.map((id) => {
                        const secao = porId.get(id);
                        if (!secao) return null;
                        const estaAtiva = ativa === id;
                        return (
                            <button
                                key={id}
                                onClick={() => onIr(id)}
                                aria-current={estaAtiva ? 'true' : undefined}
                                className={`flex items-start gap-2 rounded-sm px-2 py-1 text-left text-body-md transition-colors ${
                                    estaAtiva
                                        ? 'bg-brand/10 text-brand'
                                        : 'text-text-primary hover:bg-light-200'
                                }`}
                            >
                                <span
                                    className={`shrink-0 font-mono text-caption ${
                                        estaAtiva ? 'text-brand' : 'text-text-secondary'
                                    }`}
                                >
                                    {secao.numero}
                                </span>
                                <span className="min-w-0">{secao.titulo}</span>
                            </button>
                        );
                    })}
                </div>
            ))}
        </nav>
    );
}
