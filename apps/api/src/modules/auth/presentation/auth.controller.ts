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
import { FirebaseAdminService } from '../infra/firebase-admin.service';
import { LoginDto } from './login.dto';
import { RefreshTokenDto } from './refresh-token.dto';
import { JwtAuthGuard } from '../../../shared/guards/jwt-auth.guard';
import { SamlConfigGuard } from '../infra/saml-config.guard';
import { CurrentUser } from '../../../shared/decorators/current-user.decorator';
import { Public } from '../../../shared/decorators/public.decorator';

const SESSION_MAX_AGE_MS = 24 * 60 * 60 * 1000;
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
    private readonly firebaseAdminService: FirebaseAdminService,
  ) {}

  // ─── Email + senha ───────────────────────────────────────────────────────────
  // Tokens JWT ficam em cookies HTTP-Only — nunca expostos ao JS do cliente.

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

  // Limpa todos os cookies de sessão. @Public para funcionar mesmo com token expirado.
  @Public()
  @Post('logout')
  @HttpCode(204)
  async logout(@Req() req: any, @Res({ passthrough: true }) res: Response) {
    const isProd = process.env.NODE_ENV === 'production';
    const opts = cookieOpts(isProd);
    res.clearCookie('access_token', opts);
    res.clearCookie('refresh_token', opts);
    res.clearCookie('session', opts);

    const token =
      req.headers?.authorization?.split(' ')[1] ?? req.cookies?.access_token;
    const userId = req.user?.id;
    if (userId) {
      await this.logoutUseCase.execute(userId, token).catch(() => {});
    }
  }

  // Lê o refresh_token do cookie; emite novos cookies sem expor tokens ao cliente.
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

  // ─── Firebase session cookies (SSO Google/SAML via Firebase) ────────────────

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @Post('session-login')
  async sessionLogin(
    @Body() body: { idToken: string },
    @Res({ passthrough: true }) res: Response,
  ) {
    const sessionCookie = await this.firebaseAdminService.createSessionCookie(
      body.idToken,
      SESSION_MAX_AGE_MS,
    );
    const decoded = await this.firebaseAdminService.verifyIdToken(body.idToken);
    const tokens = await this.samlAuthUseCase.execute({
      email: decoded.email,
      displayName: decoded.name ?? decoded.email,
    });
    res.cookie('session', sessionCookie, {
      ...cookieOpts(process.env.NODE_ENV === 'production'),
      maxAge: SESSION_MAX_AGE_MS,
    });
    return { user: tokens.user };
  }

  @Public()
  @Post('session-logout')
  @HttpCode(204)
  sessionLogout(@Res({ passthrough: true }) res: Response) {
    res.clearCookie('session', { path: '/' });
  }

  // ─── Firebase ID token → cookies JWT (legado) ───────────────────────────────

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @Post('firebase-session')
  async firebaseSession(
    @Body() body: { token: string },
    @Res({ passthrough: true }) res: Response,
  ) {
    try {
      const decoded = await this.firebaseAdminService.verifyIdToken(body.token);
      const tokens = await this.samlAuthUseCase.execute({
        email: decoded.email,
        displayName: decoded.name ?? decoded.email,
      });
      const opts = cookieOpts(process.env.NODE_ENV === 'production');
      res.cookie('access_token', tokens.accessToken, { ...opts, maxAge: ACCESS_MAX_AGE_MS });
      res.cookie('refresh_token', tokens.refreshToken, { ...opts, maxAge: REFRESH_MAX_AGE_MS });
      return { user: tokens.user };
    } catch (err: any) {
      console.error('[firebase-session error]', err?.message ?? err);
      throw err;
    }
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
    const isProd = process.env.NODE_ENV === 'production';
    const opts = cookieOpts(isProd);
    res.cookie('access_token', tokens.accessToken, { ...opts, maxAge: ACCESS_MAX_AGE_MS });
    res.cookie('refresh_token', tokens.refreshToken, { ...opts, maxAge: REFRESH_MAX_AGE_MS });
    // Tokens ficam nos cookies HTTP-Only; apenas o objeto user vai na URL para inicializar o estado React
    const userParam = Buffer.from(JSON.stringify(tokens.user)).toString('base64');
    return res.redirect(302, `${frontendUrl}/login?saml_user=${userParam}`);
  }
}
