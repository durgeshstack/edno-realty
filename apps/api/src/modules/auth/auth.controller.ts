import type { FastifyReply, FastifyRequest } from 'fastify';
import { env } from '../../config/env.js';
import { UnauthorizedError } from '../../core/errors/index.js';
import { sendCreated, sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import { AUTH_CONSTANTS } from './auth.constants.js';
import {
  changePasswordSchema,
  confirmEmailChangeSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  requestEmailChangeSchema,
  requestLoginOtpSchema,
  resetPasswordSchema,
  verifyLoginOtpSchema,
} from './auth.schema.js';
import { authAccountService, type AuthAccountService } from './auth.account.service.js';
import { authService, type AuthService } from './auth.service.js';

function getRequestMeta(request: FastifyRequest) {
  return {
    ipAddress: request.ip,
    userAgent: request.headers['user-agent'],
    requestId: request.id,
  };
}

export class AuthController {
  constructor(
    private readonly service: AuthService = authService,
    private readonly accountService: AuthAccountService = authAccountService,
  ) {}

  register = async (request: FastifyRequest, reply: FastifyReply) => {
    const input = parseOrThrow(registerSchema, request.body);
    const result = await this.service.register(input, getRequestMeta(request));
    return sendCreated(reply, result, 'Account registered successfully');
  };

  login = async (request: FastifyRequest, reply: FastifyReply) => {
    const input = parseOrThrow(loginSchema, request.body);
    const result = await this.service.login(input, getRequestMeta(request));

    reply.setCookie(AUTH_CONSTANTS.REFRESH_COOKIE_NAME, result.refreshToken, {
      httpOnly: true,
      secure: env.COOKIE_SECURE,
      sameSite: 'lax',
      path: `${env.API_PREFIX}/auth`,
      maxAge: AUTH_CONSTANTS.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60,
    });

    return sendSuccess(
      reply,
      {
        user: result.user,
        accessToken: result.accessToken,
        expiresIn: result.expiresIn,
      },
      'Logged in successfully',
    );
  };

  requestLoginOtp = async (request: FastifyRequest, reply: FastifyReply) => {
    const input = parseOrThrow(requestLoginOtpSchema, request.body);
    await this.service.requestLoginOtp(input.email, getRequestMeta(request), input.portal);
    return sendSuccess(
      reply,
      { sent: true },
      'If an active account exists for this email, a verification code has been sent.',
    );
  };

  verifyLoginOtp = async (request: FastifyRequest, reply: FastifyReply) => {
    const input = parseOrThrow(verifyLoginOtpSchema, request.body);
    const result = await this.service.loginWithOtp(
      input.email,
      input.code,
      getRequestMeta(request),
      input.portal,
    );

    reply.setCookie(AUTH_CONSTANTS.REFRESH_COOKIE_NAME, result.refreshToken, {
      httpOnly: true,
      secure: env.COOKIE_SECURE,
      sameSite: 'lax',
      path: `${env.API_PREFIX}/auth`,
      maxAge: AUTH_CONSTANTS.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60,
    });

    return sendSuccess(
      reply,
      {
        user: result.user,
        accessToken: result.accessToken,
        expiresIn: result.expiresIn,
      },
      'Logged in successfully',
    );
  };

  refresh = async (request: FastifyRequest, reply: FastifyReply) => {
    const rawToken = request.cookies?.[AUTH_CONSTANTS.REFRESH_COOKIE_NAME];
    if (!rawToken) {
      throw new UnauthorizedError('Refresh token cookie is missing');
    }

    const result = await this.service.refresh(rawToken, getRequestMeta(request));

    reply.setCookie(AUTH_CONSTANTS.REFRESH_COOKIE_NAME, result.refreshToken, {
      httpOnly: true,
      secure: env.COOKIE_SECURE,
      sameSite: 'lax',
      path: `${env.API_PREFIX}/auth`,
      maxAge: AUTH_CONSTANTS.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60,
    });

    return sendSuccess(
      reply,
      { accessToken: result.accessToken, expiresIn: result.expiresIn },
      'Token refreshed successfully',
    );
  };

  logout = async (request: FastifyRequest, reply: FastifyReply) => {
    const rawToken = request.cookies?.[AUTH_CONSTANTS.REFRESH_COOKIE_NAME];
    await this.service.logout(rawToken);
    reply.clearCookie(AUTH_CONSTANTS.REFRESH_COOKIE_NAME, {
      httpOnly: true,
      secure: env.COOKIE_SECURE,
      sameSite: 'lax',
      path: `${env.API_PREFIX}/auth`,
    });
    return sendSuccess(reply, null, 'Logged out successfully');
  };

  me = async (request: FastifyRequest, reply: FastifyReply) => {
    if (!request.authUser) {
      throw new UnauthorizedError();
    }
    const user = await this.service.me(request.authUser.sub, request.authUser.role);
    return sendSuccess(reply, { user }, 'Current user retrieved');
  };

  forgotPassword = async (request: FastifyRequest, reply: FastifyReply) => {
    const input = parseOrThrow(forgotPasswordSchema, request.body);
    await this.accountService.forgotPassword(input.email, getRequestMeta(request));
    return sendSuccess(
      reply,
      null,
      'If an account exists with this email, a password reset link has been sent.',
    );
  };

  resetPassword = async (request: FastifyRequest, reply: FastifyReply) => {
    const input = parseOrThrow(resetPasswordSchema, request.body);
    await this.accountService.resetPassword(input.token, input.password, getRequestMeta(request));
    return sendSuccess(reply, null, 'Password has been reset successfully. Please sign in.');
  };

  changePassword = async (request: FastifyRequest, reply: FastifyReply) => {
    if (!request.authUser) {
      throw new UnauthorizedError();
    }
    const input = parseOrThrow(changePasswordSchema, request.body);
    await this.accountService.changePassword(
      request.authUser.sub,
      input.currentPassword,
      input.newPassword,
      getRequestMeta(request),
    );
    return sendSuccess(reply, null, 'Password updated successfully.');
  };

  requestEmailChange = async (request: FastifyRequest, reply: FastifyReply) => {
    if (!request.authUser) {
      throw new UnauthorizedError();
    }
    const input = parseOrThrow(requestEmailChangeSchema, request.body);
    const result = await this.accountService.requestEmailChange(
      request.authUser.sub,
      input.newEmail,
      input.currentPassword,
      getRequestMeta(request),
    );
    return sendSuccess(reply, result, 'Verification code sent to your new email address.');
  };

  confirmEmailChange = async (request: FastifyRequest, reply: FastifyReply) => {
    if (!request.authUser) {
      throw new UnauthorizedError();
    }
    const input = parseOrThrow(confirmEmailChangeSchema, request.body);
    const result = await this.accountService.confirmEmailChange(
      request.authUser.sub,
      input.newEmail,
      input.code,
      getRequestMeta(request),
    );
    return sendSuccess(reply, result, 'Email address updated and verified successfully.');
  };
}

export const authController = new AuthController();
