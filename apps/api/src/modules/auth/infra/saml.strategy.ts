import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy } from 'passport-saml';

@Injectable()
export class SamlStrategy extends PassportStrategy(Strategy, 'saml') {
  constructor() {
    super({
      entryPoint: process.env.SAML_ENTRY_POINT ?? '',
      issuer: process.env.SAML_ISSUER ?? 'trade-score',
      cert: (process.env.SAML_CERT ?? '').replace(/\\n/g, '\n'),
      callbackUrl: process.env.SAML_CALLBACK_URL ?? '',
      disableRequestedAuthnContext: true,
    } as any);
  }

  validate(profile: any, done: (err: any, user: any) => void): void {
    done(null, profile);
  }
}
