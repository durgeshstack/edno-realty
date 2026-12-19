import type { FastifyReply, FastifyRequest } from 'fastify';
import { ForbiddenError, UnauthorizedError } from '../core/errors/index.js';
import { verifyAccessToken } from '../core/security/index.js';

export async function authenticate(request: FastifyRequest, _reply: FastifyReply): Promise<void> {
  const authHeader = request.headers.authorization;
  const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
  const cookieToken = request.cookies?.access_token ?? null;
  const token = bearerToken ?? cookieToken;

  if (!token) {
    throw new UnauthorizedError('Authentication token is required');
  }

  request.authUser = await verifyAccessToken(token);
}

export function requireRoles(...allowedRoles: string[]) {
  return async (request: FastifyRequest, _reply: FastifyReply): Promise<void> => {
    if (!request.authUser) {
      throw new UnauthorizedError();
    }
    if (!allowedRoles.includes(request.authUser.role)) {
      throw new ForbiddenError('Insufficient role privileges');
    }
  };
}

export function requirePermissions(...requiredPermissions: string[]) {
  return async (request: FastifyRequest, _reply: FastifyReply): Promise<void> => {
    if (!request.authUser) {
      throw new UnauthorizedError();
    }
    if (request.authUser.role === 'super_admin') {
      return;
    }
    const userPerms = new Set(request.authUser.permissions);
    const hasAll = requiredPermissions.every((perm) => userPerms.has(perm));
    if (!hasAll) {
      throw new ForbiddenError('Insufficient permissions');
    }
  };
}
