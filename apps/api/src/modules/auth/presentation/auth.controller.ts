import {
  Body,
  Controller,
  Get,
  HttpCode,
  Logger,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Throttle } from '@nestjs/throttler';
import { Response } from 'express';
import { LogoutUseCase } from '../application/logout.use-case';
import { RefreshTokenUseCase } from '../application/refresh-token.use-case';
import { SamlAuthUseCase } from '../application/saml-auth.use-case';
import { FirebaseAdminService } from '../infra/firebase-admin.service';
import { RefreshTokenDto } from './refresh-token.dto';
import { JwtAuthGuard } from '../../../shared/guards/jwt-auth.guard';
import { SamlConfigGuard } from '../infra/saml-config.guard';
import { CurrentUser } from '../../../shared/decorators/current-user.decorator';
import { Public } from '../../../shared/decorators/public.decorator';
import { clientIp, clientUserAgent } from '../../../shared/utils/request-context';

const SESSION_MAX_AGE_MS = 24 * 60 * 60 * 1000;
// 30 min e não mais 2h (VULN-001): é a janela em que um access token capturado
// funciona se a revogação falhar. O front renova sozinho no 401 (lib/api/client.ts).
const ACCESS_MAX_AGE_MS = 30 * 60 * 1000;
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
  private readonly logger = new Logger(AuthController.name);

  constructor(
    private readonly logoutUseCase: LogoutUseCase,
    private readonly refreshTokenUseCase: RefreshTokenUseCase,
    private readonly samlAuthUseCase: SamlAuthUseCase,
    private readonly firebaseAdminService: FirebaseAdminService,
  ) {}

  @Public()
  @Post('logout')
  @HttpCode(204)
  async logout(@Req() req: any, @Res({ passthrough: true }) res: Response) {
    const opts = cookieOpts(process.env.NODE_ENV === 'production');
    res.clearCookie('access_token', opts);
    res.clearCookie('refresh_token', opts);
    res.clearCookie('session', opts);

    // Os cookies saem de qualquer jeito; a revogação no servidor não pode
    // impedir o navegador de sair (ver LogoutUseCase).
    await this.logoutUseCase
      .execute({
        accessToken: req.headers?.authorization?.split(' ')[1] ?? req.cookies?.access_token,
        refreshToken: req.cookies?.refresh_token ?? req.body?.refreshToken,
      })
      // Falhar aqui deixa a sessão viva no servidor com o navegador já deslogado
      // — tem de aparecer no log, não sumir.
      .catch((err) => this.logger.error(`Logout não revogou a sessão no servidor: ${err?.message ?? err}`));
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @HttpCode(204)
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
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  me(@CurrentUser() user: any) {
    return user;
  }

  // ─── Firebase SAML (session cookie) ─────────────────────────────────────────
  // Recebe o idToken do Firebase Client SDK após autenticação SAML.
  // Verifica o token via Firebase REST API (não exige Firebase Admin SDK).

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @Post('session-login')
  async sessionLogin(
    @Body() body: { idToken: string },
    @Req() req: any,
    @Res({ passthrough: true }) res: Response,
  ) {
    const apiKey = process.env.FIREBASE_API_KEY?.trim();
    // Firebase Web API keys always start with 'AIza' and are ≥35 chars
    if (!apiKey || !apiKey.startsWith('AIza') || apiKey.length < 35) {
      throw new Error('FIREBASE_API_KEY inválida ou não configurada');
    }

    const firebaseRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: body.idToken }),
      },
    );
    if (!firebaseRes.ok) {
      throw new UnauthorizedException('Token Firebase inválido');
    }
    const firebaseData = await firebaseRes.json();
    const firebaseUser = firebaseData.users?.[0];
    if (!firebaseUser?.email) {
      throw new UnauthorizedException('Email não encontrado no token Firebase');
    }

    const tokens = await this.samlAuthUseCase.execute(
      {
        email: firebaseUser.email,
        displayName: firebaseUser.displayName ?? firebaseUser.email,
      },
      { ipAddress: clientIp(req), userAgent: clientUserAgent(req) },
    );
    const opts = cookieOpts(process.env.NODE_ENV === 'production');
    res.cookie('access_token', tokens.accessToken, { ...opts, maxAge: ACCESS_MAX_AGE_MS });
    res.cookie('refresh_token', tokens.refreshToken, { ...opts, maxAge: REFRESH_MAX_AGE_MS });
    return { user: tokens.user };
  }

  @Public()
  @Post('session-logout')
  @HttpCode(204)
  sessionLogout(@Res({ passthrough: true }) res: Response) {
    res.clearCookie('session', { path: '/' });
  }

  // ─── SAML direto (passport-saml, fallback sem Firebase) ─────────────────────

  @Public()
  @Get('saml/login')
  @UseGuards(SamlConfigGuard, AuthGuard('saml'))
  samlLogin() {}

  @Public()
  @Post('saml/callback')
  @UseGuards(SamlConfigGuard, AuthGuard('saml'))
  async samlCallback(@Req() req: any, @Res() res: any) {
    const tokens = await this.samlAuthUseCase.execute(req.user, {
      ipAddress: clientIp(req),
      userAgent: clientUserAgent(req),
    });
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
