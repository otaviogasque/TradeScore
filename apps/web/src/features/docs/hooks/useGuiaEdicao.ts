'use client';

import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { User } from '@/types';
import { GUIA } from '../content/guia.content';
import { Bloco, SecaoGuia } from '../types/guia.types';
import { EdicaoSecao, guideService } from '../services/guide.service';

/// Papéis que podem editar. Espelha @Roles('ADMIN','DEV') em guide.controller.ts —
/// a tela esconde o que a API recusaria, e a API é quem realmente barra.
const PAPEIS_QUE_EDITAM = ['admin', 'dev'];

export interface SecaoExibida extends SecaoGuia {
    /// Preenchido quando esta seção está sendo exibida a partir de uma edição
    /// salva no sistema, e não do template gerado.
    edicao: EdicaoSecao | null;
    /// A edição foi feita sobre uma versão anterior do guia: desde então o
    /// template avançou e pode ter blocos que esta seção não mostra.
    baseDefasada: boolean;
    /// A seção não existe no template — foi criada pela tela. Descartar apaga a
    /// seção, em vez de devolvê-la ao texto original.
    criadaNoSistema: boolean;
}

/**
 * Mescla o guia gerado com as edições salvas no sistema, seção por seção.
 *
 * Por que seção por seção e não o documento inteiro: uma correção pontual num
 * parágrafo não deve congelar as outras 13 seções. As não editadas continuam
 * acompanhando o template a cada regeneração.
 */
export function useGuiaEdicao(currentUser: User) {
    const [edicoes, setEdicoes] = useState<Record<string, EdicaoSecao>>({});
    const [carregado, setCarregado] = useState(false);
    const [salvando, setSalvando] = useState(false);

    const podeEditar = PAPEIS_QUE_EDITAM.includes(currentUser.role);

    useEffect(() => {
        guideService
            .listSections()
            .then((lista) => {
                setEdicoes(Object.fromEntries(lista.map((e) => [e.sectionId, e])));
            })
            // Falha silenciosa de propósito: sem as edições o guia ainda serve, com
            // o texto do template. Avisar o leitor de um erro que ele não pode
            // resolver só atrapalha a leitura.
            .catch(() => {})
            .finally(() => setCarregado(true));
    }, []);

    /// Seções do template, já com a edição aplicada quando existe.
    const doTemplate = useMemo<SecaoExibida[]>(
        () =>
            GUIA.secoes.map((secao) => {
                const edicao = edicoes[secao.id] ?? null;
                return {
                    ...secao,
                    blocos: edicao ? edicao.blocks : secao.blocos,
                    edicao,
                    baseDefasada: !!edicao && edicao.baseVersion !== GUIA.versao,
                    criadaNoSistema: false,
                };
            }),
        [edicoes],
    );

    /// Seções que só existem no banco, na ordem em que foram criadas.
    const criadas = useMemo<SecaoExibida[]>(
        () =>
            Object.values(edicoes)
                .filter((e) => e.createdInSystem)
                .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
                .map((e) => ({
                    id: e.sectionId,
                    numero: e.number ?? '+',
                    titulo: e.title ?? 'Seção sem título',
                    blocos: e.blocks,
                    edicao: e,
                    // Uma seção criada aqui não tem base no template, então não há
                    // como a base ficar defasada.
                    baseDefasada: false,
                    criadaNoSistema: true,
                })),
        [edicoes],
    );

    /// Ordem de leitura: as do template primeiro, depois as criadas. Mexer nessa
    /// ordem embaralharia a sequência que o guia ensina.
    const secoes = useMemo(() => [...doTemplate, ...criadas], [doTemplate, criadas]);

    /// Grupos do índice com as seções criadas encaixadas no grupo escolhido, no fim
    /// dele. Grupo desconhecido (renomeado no template depois) cai num grupo
    /// próprio em vez de a seção desaparecer do índice.
    const grupos = useMemo(() => {
        const base = GUIA.grupos.map((g) => ({ ...g, secoes: [...g.secoes] }));
        const soltas: string[] = [];
        for (const secao of criadas) {
            const grupo = base.find((g) => g.nome === secao.edicao?.groupName);
            if (grupo) grupo.secoes.push(secao.id);
            else soltas.push(secao.id);
        }
        return soltas.length ? [...base, { nome: 'Acrescentado', secoes: soltas }] : base;
    }, [criadas]);

    const salvar = async (sectionId: string, blocos: Bloco[]) => {
        setSalvando(true);
        try {
            const salva = await guideService.saveSection(sectionId, blocos, GUIA.versao);
            setEdicoes((atual) => ({ ...atual, [sectionId]: salva }));
            toast.success('Seção salva. O guia já mostra o texto novo para todos.');
            return true;
        } catch (err: unknown) {
            // A mensagem do backend aponta o bloco com problema (ex.: "Conteúdo do
            // guia inválido em blocos[3].texto[1]") — é mais útil que um texto genérico.
            toast.error(err instanceof Error ? err.message : 'Erro ao salvar a seção. Tente novamente.');
            return false;
        } finally {
            setSalvando(false);
        }
    };

    const descartar = async (sectionId: string) => {
        setSalvando(true);
        try {
            await guideService.discardSection(sectionId);
            setEdicoes((atual) => {
                const resto = { ...atual };
                delete resto[sectionId];
                return resto;
            });
            toast.success('Edição descartada. A seção voltou ao texto original do guia.');
            return true;
        } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : 'Erro ao descartar a edição.');
            return false;
        } finally {
            setSalvando(false);
        }
    };

    const criar = async (titulo: string, grupo: string) => {
        setSalvando(true);
        try {
            const nova = await guideService.createSection(titulo, grupo, GUIA.versao);
            setEdicoes((atual) => ({ ...atual, [nova.sectionId]: nova }));
            toast.success('Seção criada. Escreva o conteúdo e salve.');
            return nova.sectionId;
        } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : 'Erro ao criar a seção.');
            return null;
        } finally {
            setSalvando(false);
        }
    };

    const renomear = async (sectionId: string, titulo: string) => {
        try {
            const atualizada = await guideService.renameSection(sectionId, titulo);
            setEdicoes((atual) => ({ ...atual, [sectionId]: atualizada }));
            return true;
        } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : 'Erro ao renomear a seção.');
            return false;
        }
    };

    return {
        secoes,
        grupos,
        podeEditar,
        carregado,
        salvando,
        // Só as correções de seções do template — seção criada não é "edição de
        // algo", e somar as duas daria um número que não explica nada.
        quantasEditadas: Object.values(edicoes).filter((e) => !e.createdInSystem).length,
        quantasCriadas: Object.values(edicoes).filter((e) => e.createdInSystem).length,
        salvar,
        descartar,
        criar,
        renomear,
    };
}
