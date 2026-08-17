import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { InvalidOperationException } from '../../../shared/exceptions/app.exceptions';
import { GuideRepository } from '../infra/guide.repository';
import {
  assertBlocosValidos,
  assertSectionIdValido,
  proximaAncoraCriada,
} from '../domain/guide-content.rules';

/**
 * Edições do guia de uso (/docs) feitas pelo sistema.
 *
 * O conteúdo base continua vindo do template, gerado para dentro do app. Aqui
 * ficam só as seções corrigidas pela tela — a página mescla as duas coisas seção
 * por seção. Uma correção pontual não congela o guia inteiro: as seções não
 * editadas continuam acompanhando o template.
 */
@Injectable()
export class ManageGuideContentUseCase {
  constructor(private readonly guideRepository: GuideRepository) {}

  /// Leitura é aberta a qualquer usuário autenticado: sem isso o guia mostraria
  /// o texto antigo para quem não é admin, ou seja, para quase todo mundo.
  async list() {
    const overrides = await this.guideRepository.findAll();
    return overrides.map((o) => this.paraResposta(o));
  }

  /**
   * Cria uma seção que não existe no template — o caminho para o guia crescer sem
   * depender de um deploy.
   *
   * Nasce com um parágrafo em branco de propósito: seção sem bloco nenhum não
   * renderiza nada, e o autor ficaria olhando um card vazio sem saber onde clicar.
   */
  async create(title: string, groupName: string, baseVersion: string, userId: string) {
    const [existentes, maiorOrdem] = await Promise.all([
      this.guideRepository.findCreatedSectionIds(),
      this.guideRepository.maiorSortOrder(),
    ]);
    const sectionId = proximaAncoraCriada(existentes);

    const criada = await this.guideRepository.createSection({
      sectionId,
      blocks: [{ t: 'paragrafo', texto: [{ t: 'texto', v: '' }] }],
      baseVersion,
      title: title.trim(),
      // O número exibido acompanha a ordem entre as criadas; o prefixo "+" separa
      // visualmente do 01–14 do template, que é numeração fechada.
      number: `+${maiorOrdem + 1}`,
      groupName,
      sortOrder: maiorOrdem + 1,
      updatedById: userId,
    });
    return this.paraResposta(criada);
  }

  /// Renomear vale só para seção criada: o título de uma seção do template vem do
  /// gerado, e mudá-lo aqui criaria duas fontes para a mesma coisa.
  async rename(sectionId: string, title: string) {
    assertSectionIdValido(sectionId);
    const existente = await this.guideRepository.findBySectionId(sectionId);
    if (!existente) throw new NotFoundException(`Seção ${sectionId} não encontrada`);
    if (!existente.createdInSystem) {
      throw new InvalidOperationException(
        'O título de uma seção do guia original vem do template e não é editável aqui',
      );
    }
    return this.paraResposta(await this.guideRepository.updateTitle(sectionId, title.trim()));
  }

  private paraResposta(o: any) {
    return {
      sectionId: o.sectionId,
      blocks: o.blocks,
      baseVersion: o.baseVersion,
      createdInSystem: o.createdInSystem,
      title: o.title,
      number: o.number,
      groupName: o.groupName,
      sortOrder: o.sortOrder,
      updatedAt: o.updatedAt,
      updatedBy: o.updatedBy ?? null,
    };
  }

  async save(sectionId: string, blocks: unknown, baseVersion: string, userId: string) {
    assertSectionIdValido(sectionId);
    // Valida ANTES de gravar: este conteúdo é renderizado direto pela página, e
    // um bloco malformado quebraria /docs para todos os perfis.
    assertBlocosValidos(blocks);

    const salvo = await this.guideRepository.upsert(
      sectionId,
      blocks as Prisma.InputJsonValue,
      baseVersion,
      userId,
    );
    return this.paraResposta(salvo);
  }

  /**
   * Apaga a linha do banco. O efeito depende da origem da seção, e é o esperado
   * nos dois casos:
   *   · seção do template → volta a ser exibida a partir do gerado;
   *   · seção criada aqui → deixa de existir no guia.
   */
  async discard(sectionId: string) {
    assertSectionIdValido(sectionId);
    const existente = await this.guideRepository.findBySectionId(sectionId);
    if (!existente) {
      throw new NotFoundException(`A seção ${sectionId} não tem edição salva para descartar`);
    }
    await this.guideRepository.remove(sectionId);
  }
}
