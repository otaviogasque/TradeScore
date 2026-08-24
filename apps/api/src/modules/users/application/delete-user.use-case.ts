import { Injectable, NotFoundException } from '@nestjs/common';
import { UsersRepository } from '../infra/users.repository';
import { TtlCacheService } from '../../../shared/cache/ttl-cache.service';
import { JWT_USER_CACHE_PREFIX } from '../../auth/infra/jwt.strategy';

@Injectable()
export class DeleteUserUseCase {
  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly cache: TtlCacheService,
  ) {}

  async execute(id: string): Promise<void> {
    const existing = await this.usersRepository.findById(id);
    if (!existing) throw new NotFoundException('Usuário não encontrado');
    await this.usersRepository.softDelete(id);
    // Exclusão precisa revogar acesso na hora — não pode esperar o cache do
    // JwtStrategy expirar (até 30s em que o usuário excluído continuaria
    // autenticado normalmente).
    this.cache.invalidate(`${JWT_USER_CACHE_PREFIX}${id}`);
  }
}
