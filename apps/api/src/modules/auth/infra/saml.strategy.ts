import { Injectable } from '@nestjs/common';

// Stub — does NOT extend PassportStrategy/passport-saml.
// passport-saml throws at construction time when cert is empty, crashing the entire API on startup.
// Real SAML handling (passport-saml strategy registration) should be added here when an IdP is configured.
@Injectable()
export class SamlStrategy {}
