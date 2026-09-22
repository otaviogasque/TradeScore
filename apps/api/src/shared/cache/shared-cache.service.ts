import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { TtlCacheService } from './ttl-cache.service';

/**
 * Cache de dois níveis para resultados caros de calcular.
 *
 * N1 — memória do processo (TtlCacheService), N2 — tabela `shared_cache`.
 *
 * Por que os dois: em serverless o N1 sozinho quase não pega, porque cada
 * instância nasce com o Map vazio e morre com ele. O dashboard tinha TTL de 30s
 * e mesmo assim recalculava a cada acesso — 1 segundo de agregação sobre 90 mil
 * parcelas, toda vez. O N2 faz uma instância aproveitar o trabalho da outra.
 *
 * E por que manter o N1: uma leitura do N2 é uma ida ao banco (~120 ms medidos
 * do Brasil). Dentro da mesma instância, repetir a tela sai de graça pelo N1.
 *
 * Não há rotina de limpeza, de propósito: `upsert` sobrescreve a linha da mesma
 * chave, e as chaves são um punhado (`dashboard-stats:all` mais uma por
 * operador). A tabela não cresce com o uso — cresce com o número de chaves
 * distintas, que é de dezenas no pior caso. Entrada vencida é ignorada na
 * leitura e substituída no próximo cálculo.
 *
 * O TTL do N1 é deliberadamente curto e limitado pelo N1_MAX_MS: ele define
 * quanto tempo uma instância pode continuar servindo algo que outra instância
 * já invalidou. Invalidar remove do N2 imediatamente e do N1 local; as demais
 * instâncias alcançam em no máximo N1_MAX_MS.
 */
const N1_MAX_MS = 15_000;

@Injectable()
export class SharedCacheService {
  private readonly logger = new Logger(SharedCacheService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly local: TtlCacheService,
  ) {}

  async getOrSet<T>(key: string, ttlMs: number, factory: () => Promise<T>): Promise<T> {
    const n1 = Math.min(ttlMs, N1_MAX_MS);

    return this.local.getOrSet(key, n1, async () => {
      const doBanco = await this.lerDoBanco<T>(key);
      if (doBanco !== undefined) return doBanco;

      const valor = await factory();
      await this.gravarNoBanco(key, valor, ttlMs);
      return valor;
    });
  }

  /**
   * Remove do N2 e do N1 local. As outras instâncias ainda podem servir o valor
   * antigo pelo N1 delas por até N1_MAX_MS — é o preço de não ter um canal de
   * invalidação entre instâncias, e é curto o bastante para a tela não mentir
   * de forma perceptível.
   */
  async invalidate(prefix: string): Promise<void> {
    this.local.invalidate(prefix);
    try {
      await this.prisma.sharedCacheEntry.deleteMany({ where: { key: { startsWith: prefix } } });
    } catch (err) {
      // Cache não é fonte de verdade: falhar ao limpar não pode derrubar a
      // operação que disparou a invalidação (criar/editar/excluir cliente).
      this.logger.warn(`Falha ao invalidar '${prefix}' no cache compartilhado: ${(err as Error)?.message}`);
    }
  }

  private async lerDoBanco<T>(key: string): Promise<T | undefined> {
    try {
      const linha = await this.prisma.sharedCacheEntry.findUnique({ where: { key } });
      if (!linha) return undefined;
      if (linha.expiresAt.getTime() <= Date.now()) return undefined;
      return linha.payload as T;
    } catch (err) {
      // Idem: banco indisponível para o cache significa recalcular, não falhar.
      this.logger.warn(`Falha ao ler '${key}' do cache compartilhado: ${(err as Error)?.message}`);
      return undefined;
    }
  }

  private async gravarNoBanco<T>(key: string, valor: T, ttlMs: number): Promise<void> {
    const expiresAt = new Date(Date.now() + ttlMs);
    const payload = valor as any;
    try {
      // upsert e não create: duas instâncias podem calcular a mesma chave ao
      // mesmo tempo (nada as coordena) e a segunda não pode quebrar por
      // conflito de chave primária. As duas calcularam o mesmo, então a última
      // a gravar vence sem prejuízo.
      await this.prisma.sharedCacheEntry.upsert({
        where: { key },
        create: { key, payload, expiresAt },
        update: { payload, expiresAt },
      });
    } catch (err) {
      this.logger.warn(`Falha ao gravar '${key}' no cache compartilhado: ${(err as Error)?.message}`);
    }
  }
}
