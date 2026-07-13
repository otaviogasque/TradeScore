import { Global, Module } from '@nestjs/common';
import { AsaasHttpClient } from './asaas-http.client';

@Global()
@Module({
  providers: [AsaasHttpClient],
  exports: [AsaasHttpClient],
})
export class AsaasModule {}
