import { Global, Module } from '@nestjs/common';
import { TokenDenylistService } from './guards/token-denylist.service';
import { TtlCacheService } from './cache/ttl-cache.service';

@Global()
@Module({
  providers: [TokenDenylistService, TtlCacheService],
  exports: [TokenDenylistService, TtlCacheService],
})
export class SharedModule {}
