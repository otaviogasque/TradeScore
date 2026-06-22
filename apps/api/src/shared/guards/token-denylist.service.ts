import { Injectable } from '@nestjs/common';

// In-memory store: não persiste entre reinicializações nem escala horizontal.
// Para multi-instância, substituir por Redis com TTL nativo.
@Injectable()
export class TokenDenylistService {
  private readonly denylist = new Map<string, number>(); // jti → expiresAtMs

  add(jti: string, expiresAt?: number): void {
    const ttl = expiresAt ?? Date.now() + 15 * 60 * 1000;
    this.denylist.set(jti, ttl);
    this.purgeExpired();
  }

  has(jti: string): boolean {
    const expiresAt = this.denylist.get(jti);
    if (expiresAt === undefined) return false;
    if (Date.now() > expiresAt) {
      this.denylist.delete(jti);
      return false;
    }
    return true;
  }

  private purgeExpired(): void {
    const now = Date.now();
    for (const [jti, expiresAt] of this.denylist) {
      if (now > expiresAt) this.denylist.delete(jti);
    }
  }
}
