import { ROLE_FROM_PRISMA } from '../../users/domain/users.entity';

export class AuthMapper {
  static toTokenResponse(data: { accessToken: string; refreshToken: string; user: any }) {
    const { passwordHash, refreshTokenHash, ...userRest } = data.user;
    return {
      accessToken: data.accessToken,
      refreshToken: data.refreshToken,
      user: {
        ...userRest,
        role: ROLE_FROM_PRISMA[userRest.role] ?? userRest.role,
      },
    };
  }
}
