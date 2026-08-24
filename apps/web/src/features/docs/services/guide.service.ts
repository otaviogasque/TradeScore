import { api } from '@/lib/api/client';
import { Bloco } from '../types/guia.types';

/// Uma seção do guia corrigida pelo sistema. O conteúdo base continua vindo do
/// template gerado — isto é só o que alguém reescreveu pela tela.
export interface EdicaoSecao {
    sectionId: string;
    blocks: Bloco[];
    /// Versão do guia gerado sobre a qual a edição foi feita.
    baseVersion: string;
    /// true = seção que não existe no template, criada pela tela. Nesse caso
    /// title/number/groupName vêm preenchidos; numa correção de seção do template
    /// eles são nulos e esses dados continuam vindo do gerado.
    createdInSystem: boolean;
    title: string | null;
    number: string | null;
    groupName: string | null;
    sortOrder: number | null;
    updatedAt: string;
    updatedBy: { id: string; name: string } | null;
}

export const guideService = {
    /// Leitura é liberada a qualquer usuário autenticado: sem isso o guia mostraria
    /// o texto antigo para quem não é admin.
    listSections: (): Promise<EdicaoSecao[]> => api.get('/guide/sections'),

    saveSection: (sectionId: string, blocks: Bloco[], baseVersion: string): Promise<EdicaoSecao> =>
        api.put(`/guide/sections/${sectionId}`, { blocks, baseVersion }),

    createSection: (title: string, groupName: string, baseVersion: string): Promise<EdicaoSecao> =>
        api.post('/guide/sections', { title, groupName, baseVersion }),

    renameSection: (sectionId: string, title: string): Promise<EdicaoSecao> =>
        api.patch(`/guide/sections/${sectionId}/title`, { title }),

    /// Numa seção do template devolve o texto original; numa criada aqui, apaga a
    /// seção do guia.
    discardSection: (sectionId: string) => api.delete(`/guide/sections/${sectionId}`),
};
