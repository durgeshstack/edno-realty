import type { FastifyRequest } from 'fastify';
import { UnauthorizedError } from '../../core/errors/index.js';
import { formatFullName } from '@real-estate/shared';
import { hashToken } from '../../core/security/index.js';
import { CUSTOMER_COOKIE_NAME } from './customer-account.constants.js';
import { findActiveCustomerSessionByHash } from './customer-account.repository.js';
import type { AuthenticatedCustomer } from './customer-account.types.js';

declare module 'fastify' {
  interface FastifyRequest {
    customer?: AuthenticatedCustomer;
  }
}

export async function authenticateCustomer(request: FastifyRequest): Promise<void> {
  const authHeader = request.headers.authorization;
  let rawToken: string | undefined;

  if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
    rawToken = authHeader.slice(7).trim();
  } else if (request.cookies && request.cookies[CUSTOMER_COOKIE_NAME]) {
    rawToken = request.cookies[CUSTOMER_COOKIE_NAME];
  }

  if (!rawToken) {
    throw new UnauthorizedError('Please sign in to access your account.');
  }

  const tokenHash = hashToken(rawToken);
  const session = await findActiveCustomerSessionByHash(tokenHash);
  if (!session) {
    throw new UnauthorizedError('Session expired or invalid. Please sign in again.');
  }

  const fullName =
    formatFullName(
      session.first_name ? String(session.first_name) : null,
      session.last_name ? String(session.last_name) : null,
    ) || String(session.email ?? 'Customer');

  request.customer = {
    id: Number(session.customer_id),
    customer_code: String(session.customer_code),
    name: fullName,
    email: String(session.email ?? ''),
    mobile: session.mobile ? String(session.mobile) : null,
    sessionId: Number(session.session_id),
  };
}
