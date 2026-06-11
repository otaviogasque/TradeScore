import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AuthController } from './presentation/auth.controller';
import { LoginUseCase } from './application/login.use-case';
import { RefreshTokenUseCase } from './application/refresh-token.use-case';
import { AuthRepository } from './infra/auth.repository';
import { JwtStrategy } from './infra/jwt.strategy';
import { JwtRefreshStrategy } from './infra/jwt-refresh.strategy';

@Module({
    imports: [
        PassportModule,
        JwtModule.registerAsync({
            imports: [ConfigModule],
            useFactory: (configService: ConfigService) => ({
                secret: configService.get('JWT_SECRET'),
                signOptions: { expiresIn: configService.get('JWT_EXPIRES_IN') },
            }),
            inject: [ConfigService],
        }),
    ],
    controllers: [AuthController],
    providers: [
        LoginUseCase,
        RefreshTokenUseCase,
        AuthRepository,
        JwtStrategy,
        JwtRefreshStrategy,
    ],
    exports: [JwtModule, JwtStrategy],
})
export class AuthModule { }