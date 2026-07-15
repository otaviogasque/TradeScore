import { Global, Module } from '@nestjs/common';
import { CieloHttpClient } from './cielo-http.client';

@Global()
@Module({
  providers: [CieloHttpClient],
  exports: [CieloHttpClient],
})
export class CieloModule {}
