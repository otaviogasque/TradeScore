import { Injectable } from '@nestjs/common';

interface CacheEntry {
  value: any;
  expiresAt: number;
}

// In-memory store: não persiste entre reinicializações nem escala horizontal
// (mesma limitação do TokenDenylistService). Serve pra evitar recalcular, a
// cada carregamento de tela, consultas pesadas (ex.: dashboard/customers "all")
// que agregam dezenas de milhares de linhas — aceita alguns segundos de
// desatualização (TTL curto) em troca de não repetir a consulta a cada request.
@Injectable()
export class TtlCacheService {
  private readonly store = new Map<string, CacheEntry>();

  async getOrSet<T>(key: string, ttlMs: number, factory: () => Promise<T>): Promise<T> {
    const hit = this.store.get(key);
    if (hit && Date.now() < hit.expiresAt) return hit.value as T;

    const value = await factory();
    this.store.set(key, { value, expiresAt: Date.now() + ttlMs });
    return value;
  }

  // Sem prefixo, limpa tudo — mutações (create/update/delete) precisam
  // invalidar antes do TTL expirar, senão a tela mostra dado desatualizado
  // (ex.: cliente apagado que continua aparecendo na listagem por até 30s).
  invalidate(prefix?: string): void {
    if (!prefix) {
      this.store.clear();
      return;
    }
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) this.store.delete(key);
    }
  }
}
