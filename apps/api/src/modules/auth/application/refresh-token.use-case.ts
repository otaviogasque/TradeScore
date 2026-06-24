import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { createHash } from 'crypto';
import { AuthRepository } from '../infra/auth.repository';

@Injectable()
export class RefreshTokenUseCase {
  constructor(
    private readonly authRepository: AuthRepository,
    private readonly jwtService: JwtService,
  ) {}

  async execute(refreshToken: string) {
    let payload: { sub: string; email: string; role: string };
    try {
      payload = this.jwtService.verify(refreshToken, {
        secret: process.env.JWT_REFRESH_SECRET,
      });
    } catch {
      throw new UnauthorizedException();
    }

    const user = await this.authRepository.findById(payload.sub);
    if (!user || !user.refreshTokenHash) throw new UnauthorizedException();

    const tokenHash = createHash('sha256').update(refreshToken).digest('hex');
    if (tokenHash !== user.refreshTokenHash) throw new UnauthorizedException();

    const newPayload = { sub: user.id, email: user.email, role: user.role };

    const accessToken = this.jwtService.sign(newPayload);
    const newRefreshToken = this.jwtService.sign(newPayload, {
      secret: process.env.JWT_REFRESH_SECRET,
      expiresIn: '7d',
    });

    const newRefreshTokenHash = createHash('sha256').update(newRefreshToken).digest('hex');
    await this.authRepository.saveRefreshTokenHash(user.id, newRefreshTokenHash);

    return { accessToken, refreshToken: newRefreshToken };
  }
}
