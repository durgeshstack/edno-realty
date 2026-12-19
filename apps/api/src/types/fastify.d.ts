import type { JwtPayload } from '../core/security/index.js';

declare module 'fastify' {
  interface FastifyRequest {
    authUser?: JwtPayload;
  }
}
