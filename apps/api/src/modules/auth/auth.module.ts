import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { AuthController } from './presentation/auth.controller';
import { LogoutUseCase } from './application/logout.use-case';
import { RefreshTokenUseCase } from './application/refresh-token.use-case';
import { AuthRepository } from './infra/auth.repository';
import { JwtStrategy } from './infra/jwt.strategy';
import { SamlStrategy } from './infra/saml.strategy';
import { SamlConfigGuard } from './infra/saml-config.guard';
import { SamlAuthUseCase } from './application/saml-auth.use-case';
import { FirebaseAdminService } from './infra/firebase-admin.service';
import { SpotUserLookupService } from './infra/spot-user-lookup.service';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [
    PassportModule,
    // registerAsync, não register: com register() a IIFE roda no *import* deste
    // arquivo, antes de o handler serverless existir — um JWT_SECRET ausente
    // derruba o módulo e a Vercel responde FUNCTION_INVOCATION_FAILED, texto
    // puro, sem nenhuma pista. Com a factory async o throw acontece durante o
    // NestFactory.create(), onde o try/catch do boot (main.ts) o captura, loga e
    // devolve 503 com o motivo real sob EXPOSE_BOOT_ERROR. Continua fatal —
    // nunca cair num segredo default — só passa a ser diagnosticável.
    JwtModule.registerAsync({
      useFactory: () => {
        const secret = process.env.JWT_SECRET;
        if (!secret) throw new Error('JWT_SECRET environment variable is not set');
        return {
          secret,
          signOptions: { expiresIn: (process.env.JWT_TTL ?? '2h') as '2h' },
        };
      },
    }),
    AuditModule,
  ],
  controllers: [AuthController],
  providers: [LogoutUseCase, RefreshTokenUseCase, SamlAuthUseCase, AuthRepository, JwtStrategy, SamlStrategy, SamlConfigGuard, FirebaseAdminService, SpotUserLookupService],
  // FirebaseAdminService exportado para que SessionCookieMiddleware (AppModule) possa injetá-lo.
  // SpotUserLookupService exportado pro UsersModule reverificar a fonte de verdade (TradeSpot)
  // quando um DEV tenta se auto-restaurar ao papel dev depois de ter trocado de papel pra teste.
  exports: [JwtModule, FirebaseAdminService, SpotUserLookupService],
})
export class AuthModule {}
