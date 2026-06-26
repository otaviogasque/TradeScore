import { Body, Controller, Get, Headers, HttpCode, Post, Req, Res, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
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

  @Public()
  @Get('saml/login')
  @UseGuards(SamlConfigGuard)
  samlLogin(@Res() res: any) {
    // SamlConfigGuard throws 503 when SAML env vars are missing.
    // When IdP is configured, integrate passport-saml here to redirect to the IdP.
    return res.status(501).json({ message: 'SAML IdP redirect not yet implemented' });
  }

  @Public()
  @Post('saml/callback')
  @UseGuards(SamlConfigGuard)
  async samlCallback(@Req() req: any, @Res() res: any) {
    // SamlConfigGuard throws 503 when SAML env vars are missing.
    // When IdP is configured, integrate passport-saml here to process the assertion.
    return res.status(501).json({ message: 'SAML callback not yet implemented' });
  }
}

