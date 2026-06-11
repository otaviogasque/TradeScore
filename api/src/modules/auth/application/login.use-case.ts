import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { AuthRepository } from '../infra/auth.repository';
import { LoginDto } from '../presentation/auth.dto';
import * as bcrypt from 'bcrypt';

@Injectable()
export class LoginUseCase {
    constructor(
        private readonly authRepository: AuthRepository,
        private readonly jwtService: JwtService,
        private readonly configService: ConfigService,
    ) { }

    async execute(dto: LoginDto) {
        const user = await this.authRepository.findByEmail(dto.email);

        if (!user) {
            throw new UnauthorizedException('Email ou senha inválidos');
        }

        // Verifica senha (suporta texto puro e bcrypt)
        const isValidPassword = user.password.startsWith('$2')
            ? await bcrypt.compare(dto.password, user.password)
            : user.password === dto.password;

        if (!isValidPassword) {
            throw new UnauthorizedException('Email ou senha inválidos');
        }

        const payload = { sub: user.id, email: user.email, role: user.role };

        return {
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                role: user.role,
                department: user.department,
                ddi: user.ddi,
                phone: user.phone,
            },
            accessToken: this.jwtService.sign(payload),
            refreshToken: this.jwtService.sign(payload, {
                secret: this.configService.get('JWT_REFRESH_SECRET'),
                expiresIn: this.configService.get('JWT_REFRESH_EXPIRES_IN'),
            }),
        };
    }
}