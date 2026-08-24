import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Put } from '@nestjs/common';
import { Roles } from '../../../shared/decorators/roles.decorator';
import { CurrentUser } from '../../../shared/decorators/current-user.decorator';
import { ManageGuideContentUseCase } from '../application/manage-guide-content.use-case';
import { SaveGuideSectionDto } from './save-guide-section.dto';
import { CreateGuideSectionDto } from './create-guide-section.dto';
import { RenameGuideSectionDto } from './rename-guide-section.dto';

@Controller('guide')
export class GuideController {
  constructor(private readonly manageGuideContentUseCase: ManageGuideContentUseCase) {}

  /// Sem @Roles: todo usuário autenticado precisa LER as edições, senão o guia
  /// mostraria o texto antigo para quem não é admin — ou seja, para quase todos.
  @Get('sections')
  list() {
    return this.manageGuideContentUseCase.list();
  }

  /// Cria uma seção que não existe no template — como o guia cresce sem deploy.
  @Post('sections')
  @Roles('ADMIN', 'DEV')
  create(@Body() dto: CreateGuideSectionDto, @CurrentUser() user: { id: string }) {
    return this.manageGuideContentUseCase.create(dto.title, dto.groupName, dto.baseVersion, user.id);
  }

  /// Renomear vale só para seção criada aqui (ver o use case).
  @Patch('sections/:sectionId/title')
  @Roles('ADMIN', 'DEV')
  rename(@Param('sectionId') sectionId: string, @Body() dto: RenameGuideSectionDto) {
    return this.manageGuideContentUseCase.rename(sectionId, dto.title);
  }

  /// Escrever é de ADMIN/DEV, como pedido. Fora deles nem o botão aparece na
  /// tela, mas a rota é a única barreira que vale: a API é chamável direto.
  @Put('sections/:sectionId')
  @Roles('ADMIN', 'DEV')
  save(
    @Param('sectionId') sectionId: string,
    @Body() dto: SaveGuideSectionDto,
    @CurrentUser() user: { id: string },
  ) {
    return this.manageGuideContentUseCase.save(sectionId, dto.blocks, dto.baseVersion, user.id);
  }

  @Delete('sections/:sectionId')
  @Roles('ADMIN', 'DEV')
  @HttpCode(HttpStatus.NO_CONTENT)
  discard(@Param('sectionId') sectionId: string) {
    return this.manageGuideContentUseCase.discard(sectionId);
  }
}
