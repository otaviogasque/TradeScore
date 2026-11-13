import { Global, Module } from '@nestjs/common';
import { TtlCacheService } from './cache/ttl-cache.service';
import { SharedCacheService } from './cache/shared-cache.service';
import { RenegotiationEventsService } from './events/renegotiation-events.service';

@Global()
@Module({
  providers: [TtlCacheService, SharedCacheService, RenegotiationEventsService],
  exports: [TtlCacheService, SharedCacheService, RenegotiationEventsService],
})
export class SharedModule {}
