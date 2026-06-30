import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { AuthController } from './presentation/auth.controller';
import { LoginUseCase } from './application/login.use-case';
import { LogoutUseCase } from './application/logout.use-case';
import { RefreshTokenUseCase } from './application/refresh-token.use-case';
import { AuthRepository } from './infra/auth.repository';
import { JwtStrategy } from './infra/jwt.strategy';
import { SamlStrategy } from './infra/saml.strategy';
import { SamlConfigGuard } from './infra/saml-config.guard';
import { SamlAuthUseCase } from './application/saml-auth.use-case';
import { FirebaseAdminService } from './infra/firebase-admin.service';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [
    PassportModule,
    JwtModule.register({
      secret: process.env.JWT_SECRET ?? 'secret',
      signOptions: { expiresIn: '2h' },
    }),
    AuditModule,
  ],
  controllers: [AuthController],
  providers: [LoginUseCase, LogoutUseCase, RefreshTokenUseCase, SamlAuthUseCase, AuthRepository, JwtStrategy, SamlStrategy, SamlConfigGuard, FirebaseAdminService],
  // FirebaseAdminService exported so SessionCookieMiddleware (registered in AppModule) can inject it
  exports: [JwtModule, FirebaseAdminService],
})
export class AuthModule {}
