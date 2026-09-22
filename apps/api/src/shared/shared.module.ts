import { Global, Module } from '@nestjs/common';
import { TokenDenylistService } from './guards/token-denylist.service';
import { TtlCacheService } from './cache/ttl-cache.service';
import { SharedCacheService } from './cache/shared-cache.service';

@Global()
@Module({
  providers: [TokenDenylistService, TtlCacheService, SharedCacheService],
  exports: [TokenDenylistService, TtlCacheService, SharedCacheService],
})
export class SharedModule {}
