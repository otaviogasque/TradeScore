import { Global, Module } from '@nestjs/common';
import { TtlCacheService } from './cache/ttl-cache.service';
import { SharedCacheService } from './cache/shared-cache.service';

@Global()
@Module({
  providers: [TtlCacheService, SharedCacheService],
  exports: [TtlCacheService, SharedCacheService],
})
export class SharedModule {}
