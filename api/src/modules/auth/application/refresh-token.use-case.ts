import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { AuthRepository } from '../infra/auth.repository';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class RefreshTokenUseCase {
    constructor(
        private readonly authRepository: AuthRepository,
        private readonly jwtService: JwtService,
        private readonly configService: ConfigService,
    ) { }

    async execute(refreshToken: string) {
        try {
            const payload = this.jwtService.verify(refreshToken, {
                secret: this.configService.get('JWT_REFRESH_SECRET'),
            });

            const user = await this.authRepository.findByEmail(payload.email);
            if (!user) throw new UnauthorizedException('Usuário não encontrado');

            const newPayload = { sub: user.id, email: user.email, role: user.role };

            return {
                accessToken: this.jwtService.sign(newPayload),
                refreshToken: this.jwtService.sign(newPayload, {
                    secret: this.configService.get('JWT_REFRESH_SECRET'),
                    expiresIn: this.configService.get('JWT_REFRESH_EXPIRES_IN'),
                }),
            };
        } catch {
            throw new UnauthorizedException('Refresh token inválido');
        }
    }
}