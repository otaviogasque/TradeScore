import { NotFoundException } from '@nestjs/common';
import { ManageGuideContentUseCase } from './manage-guide-content.use-case';
import { GuideRepository } from '../infra/guide.repository';
import { InvalidOperationException } from '../../../shared/exceptions/app.exceptions';

describe('ManageGuideContentUseCase', () => {
  let repo: Partial<GuideRepository>;
  let useCase: ManageGuideContentUseCase;

  const blocos = [{ t: 'paragrafo', texto: [{ t: 'texto', v: 'Texto corrigido.' }] }];

  beforeEach(() => {
    repo = {
      findAll: jest.fn().mockResolvedValue([]),
      findBySectionId: jest.fn().mockResolvedValue(null),
      upsert: jest.fn().mockImplementation((sectionId, blocks, baseVersion, updatedById) =>
        Promise.resolve({
          sectionId,
          blocks,
          baseVersion,
          updatedById,
          updatedAt: new Date('2026-08-17T12:00:00Z'),
          updatedBy: { id: updatedById, name: 'Dev Exemplo' },
        }),
      ),
      remove: jest.fn().mockResolvedValue(undefined),
    };
    useCase = new ManageGuideContentUseCase(repo as GuideRepository);
  });

  describe('save', () => {
    it('grava a seção com a versão de base e quem editou', async () => {
      const r = await useCase.save('s4', blocos, '1.3', 'usr-1');

      expect(repo.upsert).toHaveBeenCalledWith('s4', blocos, '1.3', 'usr-1');
      expect(r.sectionId).toBe('s4');
      expect(r.baseVersion).toBe('1.3');
      expect(r.updatedBy).toEqual({ id: 'usr-1', name: 'Dev Exemplo' });
    });

    it('valida ANTES de gravar — conteúdo inválido não chega ao banco', async () => {
      await expect(useCase.save('s4', [{ t: 'inventado' }], '1.3', 'usr-1'))
        .rejects.toThrow(InvalidOperationException);
      expect(repo.upsert).not.toHaveBeenCalled();
    });

    it('recusa âncora de seção fora do padrão', async () => {
      await expect(useCase.save('../etc', blocos, '1.3', 'usr-1'))
        .rejects.toThrow(/Seção inválida/);
      expect(repo.upsert).not.toHaveBeenCalled();
    });
  });

  describe('discard', () => {
    it('apaga a edição para a seção voltar ao texto do template', async () => {
      (repo.findBySectionId as jest.Mock).mockResolvedValue({ sectionId: 's4' });

      await useCase.discard('s4');

      expect(repo.remove).toHaveBeenCalledWith('s4');
    });

    it('404 quando não há edição salva — nada a descartar', async () => {
      await expect(useCase.discard('s4')).rejects.toThrow(NotFoundException);
      expect(repo.remove).not.toHaveBeenCalled();
    });
  });

  describe('list', () => {
    it('devolve só o necessário para a tela mesclar', async () => {
      (repo.findAll as jest.Mock).mockResolvedValue([
        {
          sectionId: 's4',
          blocks: blocos,
          baseVersion: '1.2',
          updatedAt: new Date('2026-08-17T12:00:00Z'),
          updatedBy: { id: 'usr-1', name: 'Dev Exemplo' },
          // Campos que não devem vazar para o cliente.
          id: 'row-1',
          updatedById: 'usr-1',
          createdAt: new Date(),
        },
      ]);

      const [item] = await useCase.list();

      // Lista fechada de propósito: se um campo novo do banco entrar aqui sem
      // decisão, o teste avisa. `id` e `updatedById` não devem vazar.
      expect(Object.keys(item).sort()).toEqual([
        'baseVersion',
        'blocks',
        'createdInSystem',
        'groupName',
        'number',
        'sectionId',
        'sortOrder',
        'title',
        'updatedAt',
        'updatedBy',
      ]);
    });
  });

  describe('create', () => {
    beforeEach(() => {
      repo.findCreatedSectionIds = jest.fn().mockResolvedValue([]);
      repo.maiorSortOrder = jest.fn().mockResolvedValue(0);
      repo.createSection = jest.fn().mockImplementation((d) =>
        Promise.resolve({ ...d, createdInSystem: true, updatedAt: new Date(0), updatedBy: null }),
      );
    });

    it('cria a primeira seção como c1, com um parágrafo em branco', async () => {
      const r = await useCase.create('Cobrança por WhatsApp', 'Consulta', '1.3', 'usr-1');

      expect(r.sectionId).toBe('c1');
      expect(r.createdInSystem).toBe(true);
      expect(r.title).toBe('Cobrança por WhatsApp');
      expect(r.groupName).toBe('Consulta');
      // Nasce com bloco: seção sem nenhum não renderiza nada e o autor ficaria
      // olhando um card vazio.
      expect(r.blocks).toEqual([{ t: 'paragrafo', texto: [{ t: 'texto', v: '' }] }]);
    });

    it('usa a próxima âncora livre e não colide com o espaço de nomes do template', async () => {
      (repo.findCreatedSectionIds as jest.Mock).mockResolvedValue(['c1', 'c3']);
      (repo.maiorSortOrder as jest.Mock).mockResolvedValue(3);

      const r = await useCase.create('Outra', 'Consulta', '1.3', 'usr-1');

      expect(r.sectionId).toBe('c4');
      expect(r.number).toBe('+4');
      expect(r.sortOrder).toBe(4);
    });

    it('apara o título', async () => {
      const r = await useCase.create('   Com espaços   ', 'Consulta', '1.3', 'usr-1');
      expect(r.title).toBe('Com espaços');
    });
  });

  describe('rename', () => {
    it('renomeia seção criada no sistema', async () => {
      (repo.findBySectionId as jest.Mock).mockResolvedValue({ sectionId: 'c1', createdInSystem: true });
      repo.updateTitle = jest.fn().mockResolvedValue({
        sectionId: 'c1', title: 'Novo', createdInSystem: true, blocks: [], baseVersion: '1.3',
        number: '+1', groupName: 'Consulta', sortOrder: 1, updatedAt: new Date(0), updatedBy: null,
      });

      const r = await useCase.rename('c1', '  Novo  ');

      expect(repo.updateTitle).toHaveBeenCalledWith('c1', 'Novo');
      expect(r.title).toBe('Novo');
    });

    it('recusa renomear seção do template — o título vem do gerado', async () => {
      (repo.findBySectionId as jest.Mock).mockResolvedValue({ sectionId: 's4', createdInSystem: false });
      repo.updateTitle = jest.fn();

      await expect(useCase.rename('s4', 'Outro nome')).rejects.toThrow(InvalidOperationException);
      expect(repo.updateTitle).not.toHaveBeenCalled();
    });

    it('404 quando a seção não existe no banco', async () => {
      (repo.findBySectionId as jest.Mock).mockResolvedValue(null);
      await expect(useCase.rename('c9', 'Nome')).rejects.toThrow(NotFoundException);
    });
  });
});
