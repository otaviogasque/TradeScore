import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy } from 'passport-saml';

@Injectable()
export class SamlStrategy extends PassportStrategy(Strategy, 'saml') {
  constructor() {
    super(SamlStrategy.buildOptions());
  }

  // Static method avoids referencing `this` before super() in the constructor.
  // Placeholder values are used when env vars are absent so the module loads without crashing;
  // SamlConfigGuard blocks all SAML routes when SAML_ENTRY_POINT / SAML_CERT are not set.
  private static buildOptions() {
    return {
      entryPoint: process.env.SAML_ENTRY_POINT || 'https://placeholder.example.com/sso',
      issuer: process.env.SAML_ISSUER || 'tradescore',
      callbackUrl:
        process.env.SAML_CALLBACK_URL || 'http://localhost:3001/api/auth/saml/callback',
      cert: process.env.SAML_CERT || 'placeholder',
      wantAuthnResponseSigned: true,
      wantAssertionsSigned: true,
      disableRequestedAuthnContext: false,
    };
  }

  async validate(profile: any): Promise<any> {
    return profile;
  }
}
