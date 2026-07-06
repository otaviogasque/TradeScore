import { CanActivate, Injectable, ServiceUnavailableException } from '@nestjs/common';

@Injectable()
export class SamlConfigGuard implements CanActivate {
  canActivate(): boolean {
    if (!process.env.SAML_ENTRY_POINT || !process.env.SAML_CERT) {
      throw new ServiceUnavailableException('SSO não configurado neste ambiente');
    }
    return true;
  }
}
