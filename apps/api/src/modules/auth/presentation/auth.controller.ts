import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Throttle } from '@nestjs/throttler';
import { Response } from 'express';
import { LoginUseCase } from '../application/login.use-case';
import { LogoutUseCase } from '../application/logout.use-case';
import { RefreshTokenUseCase } from '../application/refresh-token.use-case';
import { SamlAuthUseCase } from '../application/saml-auth.use-case';
import { LoginDto } from './login.dto';
import { RefreshTokenDto } from './refresh-token.dto';
import { JwtAuthGuard } from '../../../shared/guards/jwt-auth.guard';
import { SamlConfigGuard } from '../infra/saml-config.guard';
import { CurrentUser } from '../../../shared/decorators/current-user.decorator';
import { Public } from '../../../shared/decorators/public.decorator';

const ACCESS_MAX_AGE_MS = 2 * 60 * 60 * 1000;
const REFRESH_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

function cookieOpts(isProduction: boolean) {
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: (isProduction ? 'none' : 'lax') as 'none' | 'lax',
    path: '/',
  };
}

@Controller('auth')
export class AuthController {
  constructor(
    private readonly loginUseCase: LoginUseCase,
    private readonly logoutUseCase: LogoutUseCase,
    private readonly refreshTokenUseCase: RefreshTokenUseCase,
    private readonly samlAuthUseCase: SamlAuthUseCase,
  ) {}

  // ─── Email + senha ───────────────────────────────────────────────────────────

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @Post('login')
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const tokens = await this.loginUseCase.execute(dto.email, dto.password);
    const opts = cookieOpts(process.env.NODE_ENV === 'production');
    res.cookie('access_token', tokens.accessToken, { ...opts, maxAge: ACCESS_MAX_AGE_MS });
    res.cookie('refresh_token', tokens.refreshToken, { ...opts, maxAge: REFRESH_MAX_AGE_MS });
    return { user: tokens.user };
  }

  @Public()
  @Post('logout')
  @HttpCode(204)
  async logout(@Req() req: any, @Res({ passthrough: true }) res: Response) {
    const opts = cookieOpts(process.env.NODE_ENV === 'production');
    res.clearCookie('access_token', opts);
    res.clearCookie('refresh_token', opts);

    const token =
      req.headers?.authorization?.split(' ')[1] ?? req.cookies?.access_token;
    const userId = req.user?.id;
    if (userId) {
      await this.logoutUseCase.execute(userId, token).catch(() => {});
    }
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('refresh')
  async refresh(
    @Body() dto: RefreshTokenDto,
    @Req() req: any,
    @Res({ passthrough: true }) res: Response,
  ) {
    const token = dto.refreshToken ?? req.cookies?.refresh_token;
    if (!token) throw new UnauthorizedException('Token de atualização não encontrado');

    const tokens = await this.refreshTokenUseCase.execute(token);
    const opts = cookieOpts(process.env.NODE_ENV === 'production');
    res.cookie('access_token', tokens.accessToken, { ...opts, maxAge: ACCESS_MAX_AGE_MS });
    res.cookie('refresh_token', tokens.refreshToken, { ...opts, maxAge: REFRESH_MAX_AGE_MS });
    return { user: tokens.user };
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  me(@CurrentUser() user: any) {
    return user;
  }

  // ─── SAML direto (passport-saml) ────────────────────────────────────────────

  @Public()
  @Get('saml/login')
  @UseGuards(SamlConfigGuard, AuthGuard('saml'))
  samlLogin() {}

  @Public()
  @Post('saml/callback')
  @UseGuards(SamlConfigGuard, AuthGuard('saml'))
  async samlCallback(@Req() req: any, @Res() res: any) {
    const tokens = await this.samlAuthUseCase.execute(req.user);
    const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:3000')
      .split(',')[0]
      .trim();
    const opts = cookieOpts(process.env.NODE_ENV === 'production');
    res.cookie('access_token', tokens.accessToken, { ...opts, maxAge: ACCESS_MAX_AGE_MS });
    res.cookie('refresh_token', tokens.refreshToken, { ...opts, maxAge: REFRESH_MAX_AGE_MS });
    const userParam = Buffer.from(JSON.stringify(tokens.user)).toString('base64');
    return res.redirect(302, `${frontendUrl}/login?saml_user=${userParam}`);
  }
}
