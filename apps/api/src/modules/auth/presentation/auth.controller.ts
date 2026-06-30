import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Post,
  Req,
  Res,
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

const SESSION_MAX_AGE_MS = 24 * 60 * 60 * 1000; // 24 horas

@Controller('auth')
export class AuthController {
  constructor(
    private readonly loginUseCase: LoginUseCase,
    private readonly logoutUseCase: LogoutUseCase,
    private readonly refreshTokenUseCase: RefreshTokenUseCase,
    private readonly samlAuthUseCase: SamlAuthUseCase,
    private readonly firebaseAdminService: FirebaseAdminService,
  ) {}

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @Post('login')
  login(@Body() dto: LoginDto) {
    return this.loginUseCase.execute(dto.email, dto.password);
  }

  @UseGuards(JwtAuthGuard)
  @Post('logout')
  @HttpCode(204)
  logout(@CurrentUser() user: { id: string }, @Headers('authorization') auth: string) {
    const token = auth?.split(' ')[1];
    return this.logoutUseCase.execute(user.id, token);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('refresh')
  refresh(@Body() dto: RefreshTokenDto) {
    return this.refreshTokenUseCase.execute(dto.refreshToken);
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  me(@CurrentUser() user: any) {
    return user;
  }

  // ─── Firebase session cookies ───────────────────────────────────────────────

  // Recebe o idToken do Firebase Client SDK, cria um session cookie HTTP-Only de 24h.
  // Também faz find-or-create do usuário no banco para retornar { user }.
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

    const isProduction = process.env.NODE_ENV === 'production';
    res.cookie('session', sessionCookie, {
      httpOnly: true,
      secure: isProduction,
      // 'none' permite envio cross-origin (necessário em produção com HTTPS).
      // Em desenvolvimento usa 'lax' pois HTTPS não está disponível localmente.
      sameSite: isProduction ? 'none' : 'lax',
      maxAge: SESSION_MAX_AGE_MS,
      path: '/',
    });

    return { user: tokens.user };
  }

  // Limpa o session cookie. @Public pois precisa funcionar mesmo com JWT expirado.
  @Public()
  @Post('session-logout')
  @HttpCode(204)
  sessionLogout(@Res({ passthrough: true }) res: Response) {
    res.clearCookie('session', { path: '/' });
  }

  // ─── Firebase ID token → JWT (legado / compatibilidade) ─────────────────────

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @Post('firebase-session')
  async firebaseSession(@Body() body: { token: string }) {
    try {
      const decoded = await this.firebaseAdminService.verifyIdToken(body.token);
      return await this.samlAuthUseCase.execute({
        email: decoded.email,
        displayName: decoded.name ?? decoded.email,
      });
    } catch (err: any) {
      console.error('[firebase-session error]', err?.message ?? err);
      throw err;
    }
  }

  // ─── SAML direto (passport-saml) ────────────────────────────────────────────

  @Public()
  @Get('saml/login')
  @UseGuards(SamlConfigGuard, AuthGuard('saml'))
  samlLogin() {
    // AuthGuard('saml') redireciona ao IdP automaticamente
  }

  @Public()
  @Post('saml/callback')
  @UseGuards(SamlConfigGuard, AuthGuard('saml'))
  async samlCallback(@Req() req: any, @Res() res: any) {
    const tokens = await this.samlAuthUseCase.execute(req.user);
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
    const userParam = Buffer.from(JSON.stringify(tokens.user)).toString('base64');
    const redirectUrl =
      `${frontendUrl}/login` +
      `?saml_access=${tokens.accessToken}` +
      `&saml_refresh=${tokens.refreshToken}` +
      `&saml_user=${userParam}`;
    return res.redirect(302, redirectUrl);
  }
}
