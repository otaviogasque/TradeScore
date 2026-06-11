import { Controller, Post, Body, UseGuards, Req } from '@nestjs/common';
import { LoginUseCase } from '../application/login.use-case';
import { RefreshTokenUseCase } from '../application/refresh-token.use-case';
import { LoginDto } from './auth.dto';
import { JwtRefreshGuard } from './auth.guard';

@Controller('auth')
export class AuthController {
    constructor(
        private readonly loginUseCase: LoginUseCase,
        private readonly refreshTokenUseCase: RefreshTokenUseCase,
    ) { }

    @Post('login')
    login(@Body() dto: LoginDto) {
        return this.loginUseCase.execute(dto);
    }

    @Post('refresh')
    @UseGuards(JwtRefreshGuard)
    refresh(@Req() req: any) {
        return this.refreshTokenUseCase.execute(req.body.refreshToken);
    }
}