import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../infra/prisma/prisma.service';

@Injectable()
export class GuideRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAll() {
    return this.prisma.guideSectionOverride.findMany({
      include: { updatedBy: { select: { id: true, name: true } } },
      // sortOrder primeiro para as seções criadas saírem na ordem em que devem
      // aparecer no guia; sectionId desempata e dá resultado estável.
      orderBy: [{ sortOrder: 'asc' }, { sectionId: 'asc' }],
    });
  }

  /// Só as âncoras, para calcular a próxima livre sem trazer o conteúdo inteiro.
  async findCreatedSectionIds(): Promise<string[]> {
    const linhas = await this.prisma.guideSectionOverride.findMany({
      where: { createdInSystem: true },
      select: { sectionId: true },
    });
    return linhas.map((l) => l.sectionId);
  }

  async maiorSortOrder(): Promise<number> {
    const r = await this.prisma.guideSectionOverride.aggregate({
      where: { createdInSystem: true },
      _max: { sortOrder: true },
    });
    return r._max.sortOrder ?? 0;
  }

  createSection(dados: {
    sectionId: string;
    blocks: Prisma.InputJsonValue;
    baseVersion: string;
    title: string;
    number: string;
    groupName: string;
    sortOrder: number;
    updatedById: string;
  }) {
    return this.prisma.guideSectionOverride.create({
      data: { ...dados, createdInSystem: true },
      include: { updatedBy: { select: { id: true, name: true } } },
    });
  }

  /// Upsert por sectionId: salvar de novo substitui a edição anterior daquela
  /// seção. Não guarda histórico — quem quiser voltar ao original descarta a
  /// edição e a página volta a usar o conteúdo gerado do template.
  /// Só os blocos e a autoria mudam: título, número e grupo de uma seção criada
  /// não são tocados aqui, e numa seção do template eles nem existem (ficam nulos,
  /// vindos do gerado).
  upsert(sectionId: string, blocks: Prisma.InputJsonValue, baseVersion: string, updatedById: string) {
    return this.prisma.guideSectionOverride.upsert({
      where: { sectionId },
      create: { sectionId, blocks, baseVersion, updatedById },
      update: { blocks, baseVersion, updatedById },
      include: { updatedBy: { select: { id: true, name: true } } },
    });
  }

  updateTitle(sectionId: string, title: string) {
    return this.prisma.guideSectionOverride.update({
      where: { sectionId },
      data: { title },
      include: { updatedBy: { select: { id: true, name: true } } },
    });
  }

  findBySectionId(sectionId: string) {
    return this.prisma.guideSectionOverride.findUnique({ where: { sectionId } });
  }

  remove(sectionId: string) {
    return this.prisma.guideSectionOverride.delete({ where: { sectionId } });
  }
}
