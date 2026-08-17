'use client';

import { Fragment } from 'react';
import { Badge, BadgeVariant } from '@/components/ui/Badge';
import { CorEtiqueta, Inline, MarcaPermissao } from '../types/guia.types';

/// As seis cores de etiqueta do guia são as seis do token set "04 — Tags de
/// Status". Mapeadas para a Badge do sistema em vez de recriar o estilo: é o
/// mesmo componente que o usuário vê nas telas descritas, o que faz a citação no
/// texto bater com a etiqueta real.
const VARIANTE_POR_COR: Record<CorEtiqueta, BadgeVariant> = {
    verde: 'success',
    vermelha: 'danger',
    laranja: 'warning',
    azul: 'info',
    roxa: 'purple',
    cinza: 'default',
};

/// Marcadores da tabela de permissões. C tem cor de "pode"; L é neutro, porque
/// leitura não é permissão de ação; X é apagado de propósito — a ausência não
/// deve puxar o olho numa tabela de 5 colunas por 20 linhas.
const MARCA: Record<MarcaPermissao, { classe: string; titulo: string }> = {
    C: {
        classe: 'border-status-green bg-status-green/10 text-black',
        titulo: 'Acesso completo',
    },
    L: {
        classe: 'border-light-400 bg-light-200 text-text-primary',
        titulo: 'Somente leitura',
    },
    X: {
        classe: 'border-transparent text-text-secondary',
        titulo: 'Sem acesso',
    },
};

/**
 * Renderiza a sequência de trechos de um parágrafo, célula ou legenda.
 *
 * O `\n` que o gerador emite no lugar de `<br>` vira quebra de verdade — sem
 * isso o texto sairia com um espaço no lugar da linha nova.
 */
export function GuiaTexto({ trechos }: { trechos: Inline[] }) {
    return (
        <>
            {trechos.map((trecho, i) => {
                switch (trecho.t) {
                    case 'texto':
                        return <ComQuebras key={i} texto={trecho.v} />;

                    case 'forte':
                        return (
                            <strong key={i} className="text-body-md-semi">
                                <ComQuebras texto={trecho.v} />
                            </strong>
                        );

                    case 'codigo':
                        return (
                            <code
                                key={i}
                                className="rounded-xs bg-light-200 px-1.5 py-0.5 font-mono text-body-md text-text-primary"
                            >
                                {trecho.v}
                            </code>
                        );

                    case 'etiqueta':
                        // align-middle: a Badge tem 28px de altura e, no meio de uma
                        // linha de 14px, sem isso ela empurra a linha de base e o
                        // parágrafo fica com o espaçamento irregular.
                        return (
                            <Badge key={i} variant={VARIANTE_POR_COR[trecho.cor]} className="mx-0.5 align-middle">
                                {trecho.v}
                            </Badge>
                        );

                    case 'marca':
                        return (
                            <span
                                key={i}
                                title={MARCA[trecho.v].titulo}
                                className={`inline-block min-w-[24px] rounded-xs border px-1.5 text-center font-mono text-caption-bold ${MARCA[trecho.v].classe}`}
                            >
                                {trecho.v}
                            </span>
                        );

                    default:
                        return null;
                }
            })}
        </>
    );
}

function ComQuebras({ texto }: { texto: string }) {
    if (!texto.includes('\n')) return <>{texto}</>;
    const partes = texto.split('\n');
    return (
        <>
            {partes.map((parte, i) => (
                <Fragment key={i}>
                    {i > 0 && <br />}
                    {parte}
                </Fragment>
            ))}
        </>
    );
}
