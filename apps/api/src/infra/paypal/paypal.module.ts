import { Global, Module } from '@nestjs/common';
import { PaypalHttpClient } from './paypal-http.client';

@Global()
@Module({
  providers: [PaypalHttpClient],
  exports: [PaypalHttpClient],
})
export class PaypalModule {}
