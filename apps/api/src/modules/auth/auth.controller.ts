import type { FastifyReply, FastifyRequest } from 'fastify';
import { env } from '../../config/env.js';
import { UnauthorizedError } from '../../core/errors/index.js';
import { sendCreated, sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import { AUTH_CONSTANTS } from './auth.constants.js';
import { loginSchema, registerSchema } from './auth.schema.js';
import { authService, type AuthService } from './auth.service.js';

function getRequestMeta(request: FastifyRequest) {
  return {
    ipAddress: request.ip,
    userAgent: request.headers['user-agent'],
    requestId: request.id,
  };
}

export class AuthController {
  constructor(private readonly service: AuthService = authService) {}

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
      path: `${env.API_PREFIX}/auth`,
    });
    return sendSuccess(reply, null, 'Logged out successfully');
  };

  me = async (request: FastifyRequest, reply: FastifyReply) => {
    if (!request.authUser) {
      throw new UnauthorizedError();
    }
    const user = await this.service.me(request.authUser.sub);
    return sendSuccess(reply, { user }, 'Current user retrieved');
  };
}

export const authController = new AuthController();
