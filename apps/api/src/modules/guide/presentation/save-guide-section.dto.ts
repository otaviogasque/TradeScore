import { IsArray, IsString, Matches, MaxLength } from 'class-validator';

export class SaveGuideSectionDto {
  /// A forma dos blocos é validada no domínio (assertBlocosValidos), que devolve o
  /// caminho exato do problema — class-validator só garante que veio uma lista.
  @IsArray()
  blocks: unknown[];

  /// Versão do guia gerado sobre a qual a edição foi feita, para a tela poder
  /// avisar depois que o template avançou e esta seção ficou sobre base antiga.
  @IsString()
  @MaxLength(20)
  @Matches(/^[\d.]+$/, { message: 'baseVersion deve ser algo como "1.3"' })
  baseVersion: string;
}
