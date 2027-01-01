import {
  Get,
  Delete,
  Param,
  Controller,
  Post,
  Body,
  UseGuards,
  Req,
  Res,
  HttpCode,
  HttpStatus,
  HttpException,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from '@/auth/auth.service';
import { LoginDto } from '@/auth/dto/login.dto';
import { RegisterDto } from '@/auth/dto/register.dto';
import { ChangeEmailDto } from '@/auth/dto/change-email.dto';
import { ChangePasswordDto } from '@/auth/dto/change-password.dto';
import { UpdateProfileDto } from '@/auth/dto/update-profile.dto';
import { ForgotPasswordDto } from '@/auth/dto/forgot-password.dto';
import { ResetPasswordDto } from '@/auth/dto/reset-password.dto';
import { VerifyEmailDto } from '@/auth/dto/verify-email.dto';
import { ApiRegisterUser } from '@/auth/swagger/auth.post.register.swagger';
import { ApiLoginUser } from '@/auth/swagger/auth.post.login.swagger';
import { ApiRefreshTokens } from '@/auth/swagger/auth.post.refresh.swagger';
import { JwtRefreshAuthGuard } from '@/auth/jwt-refresh-auth.guard';
import { JwtAuthGuard } from '@/auth/jwt-auth.guard';
import type { AuthenticatedRequest } from '@/common/interfaces/request.interface';
import type { Response } from 'express';

const AUTH_THROTTLE_LIMIT = Number(process.env.AUTH_THROTTLE_LIMIT ?? 5);

/** Throttle por email p/ envio de emails (resend/forgot) — anti inbox bombing.
 *  Em-memória (janela deslizante); suficiente p/ abuso de volume. */
const EMAIL_SEND_LIMIT = Number(process.env.EMAIL_SEND_LIMIT ?? 3);
const EMAIL_SEND_WINDOW_MS = 60 * 60_000;
const EMAIL_SEND_MAX_KEYS = 10_000;
const emailSendLog = new Map<string, number[]>();

function pruneEmailSendLog(now: number): void {
  for (const [key, timestamps] of emailSendLog) {
    const active = timestamps.filter((t) => now - t < EMAIL_SEND_WINDOW_MS);
    if (active.length === 0) {
      emailSendLog.delete(key);
    } else if (active.length !== timestamps.length) {
      emailSendLog.set(key, active);
    }
  }
  while (emailSendLog.size > EMAIL_SEND_MAX_KEYS) {
    const oldest = emailSendLog.keys().next();
    if (oldest.done) break;
    emailSendLog.delete(oldest.value);
  }
}

function emailSendAllowed(email: string): boolean {
  const now = Date.now();
  const normalized = email.trim().toLowerCase();
  const hits = (emailSendLog.get(normalized) ?? []).filter(
    (t) => now - t < EMAIL_SEND_WINDOW_MS,
  );
  if (hits.length >= EMAIL_SEND_LIMIT) {
    emailSendLog.delete(normalized);
    emailSendLog.set(normalized, hits);
    return false;
  }
  hits.push(now);
  emailSendLog.delete(normalized);
  emailSendLog.set(normalized, hits);
  if (emailSendLog.size > EMAIL_SEND_MAX_KEYS) {
    pruneEmailSendLog(now);
  }
  return true;
}

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  @ApiRegisterUser()
  @Throttle({ default: { limit: AUTH_THROTTLE_LIMIT, ttl: 60_000 } })
  async register(@Body() registerDto: RegisterDto) {
    return await this.authService.register(registerDto);
  }

  @Post('verify-email')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async verifyEmail(@Body() dto: VerifyEmailDto) {
    return this.authService.verifyEmail(dto.email, dto.code);
  }

  @Post('resend-verification')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  async resendVerification(@Body('email') email: string) {
    if (!emailSendAllowed(email)) {
      // @nestjs/common não exporta TooManyRequestsException — usa HttpException
      // com status 429 (mesma semântica do throttle do Nest).
      throw new HttpException(
        'Muitas solicitações para este email. Tente novamente mais tarde.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    return this.authService.resendVerificationCode(email);
  }

  @Post('login')
  @ApiLoginUser()
  @Throttle({ default: { limit: AUTH_THROTTLE_LIMIT, ttl: 60_000 } })
  async login(
    @Body() loginDto: LoginDto,
    @Res({ passthrough: true }) res: Response,
    @Req() req?: AuthenticatedRequest,
  ) {
    const result = await this.authService.login(loginDto, {
      ip: req?.ip,
      userAgent: req?.get('user-agent')?.slice(0, 500),
    });
    this.authService.setAuthCookies(
      res,
      result.access_token,
      result.refresh_token,
      result.user.role,
      result.user,
    );
    return { user: result.user };
  }

  @Get('sessions')
  @UseGuards(JwtAuthGuard)
  sessions(@Req() req: AuthenticatedRequest) {
    return this.authService.sessions(req.user.id, req.user.sid);
  }
  @Delete('sessions/:id')
  @UseGuards(JwtAuthGuard)
  async revoke(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.authService.revokeSessions(req.user.id, req.user.sid, id);
    if (id === 'all' || id === req.user.sid)
      this.authService.clearAuthCookies(res);
    return { ok: true };
  }

  @Post('refresh')
  @ApiRefreshTokens()
  @UseGuards(JwtRefreshAuthGuard)
  async refreshTokens(
    @Req() req: AuthenticatedRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    const userId = req.user.id;
    const tokens = await this.authService.refreshTokens(
      userId,
      req.user.refreshToken!,
    );
    this.authService.setAuthCookies(
      res,
      tokens.access_token,
      tokens.refresh_token,
      tokens.user.role,
      tokens.user,
    );
    return { user: tokens.user };
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(
    @Req() req: AuthenticatedRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    const refreshToken = req.cookies?.['refresh_token'] as string | undefined;
    if (refreshToken) {
      await this.authService
        .revokeRefreshToken(refreshToken)
        .catch(() => undefined);
    }
    this.authService.clearAuthCookies(res);
    return { message: 'Logout realizado com sucesso.' };
  }

  // ── Password reset ─────────────────────────────────────────────────

  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: AUTH_THROTTLE_LIMIT, ttl: 60_000 } })
  async forgotPassword(@Body() dto: ForgotPasswordDto) {
    if (!emailSendAllowed(dto.email)) {
      // Resposta genérica (mesma do fluxo normal) p/ não diferenciar por 429.
      return {
        message: 'Se o email existir, um link de redefinição foi enviado.',
      };
    }
    return this.authService.forgotPassword(dto.email);
  }

  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: AUTH_THROTTLE_LIMIT, ttl: 60_000 } })
  async resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto.token, dto.newPassword);
  }

  // ── Settings endpoints ──────────────────────────────────────────────

  @Post('change-email')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async requestEmailChange(
    @Body() dto: ChangeEmailDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.authService.requestEmailChange(
      req.user.id,
      dto.newEmail,
      dto.password,
    );
  }

  @Post('confirm-email')
  @HttpCode(HttpStatus.OK)
  async confirmEmailChangePost(@Body('token') token: string) {
    return this.authService.confirmEmailChange(token);
  }

  @Post('change-password')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async changePassword(
    @Body() dto: ChangePasswordDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.authService.changePassword(
      req.user.id,
      dto.currentPassword,
      dto.newPassword,
    );
  }

  @Post('update-profile')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async updateProfile(
    @Body() dto: UpdateProfileDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.authService.updateProfile(req.user.id, dto.name, dto.userName);
  }
}
