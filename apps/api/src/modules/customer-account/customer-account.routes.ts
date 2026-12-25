import type { FastifyInstance } from 'fastify';
import { CUSTOMER_ACCOUNT_RATE_LIMIT } from './customer-account.constants.js';
import {
  deleteSessionHandler,
  emailChangeSendOtpHandler,
  emailChangeVerifyOtpHandler,
  getEnquiryDetailHandler,
  getProfileHandler,
  getSiteVisitDetailHandler,
  listEnquiriesHandler,
  listSessionsHandler,
  listSiteVisitsHandler,
  loginResendOtpHandler,
  loginSendOtpHandler,
  loginVerifyOtpHandler,
  logoutAllHandler,
  logoutHandler,
  meHandler,
  updateProfileHandler,
} from './customer-account.controller.js';
import { authenticateCustomer } from './customer-account.middleware.js';

/**
 * Customer Account endpoints (CP-04): email OTP login + self-service read-only enquiries/visits + profile/sessions.
 */
export async function customerAccountRoutes(app: FastifyInstance): Promise<void> {
  const rateLimitConfig = { config: { rateLimit: CUSTOMER_ACCOUNT_RATE_LIMIT } };

  // Public OTP login routes
  app.post('/auth/send-otp', rateLimitConfig, loginSendOtpHandler);
  app.post('/auth/verify-otp', rateLimitConfig, loginVerifyOtpHandler);
  app.post('/auth/resend-otp', rateLimitConfig, loginResendOtpHandler);

  // Authenticated customer-scoped routes
  app.register(async (protectedApp) => {
    protectedApp.addHook('preHandler', authenticateCustomer);

    protectedApp.post('/auth/logout', logoutHandler);
    protectedApp.post('/auth/logout-all', logoutAllHandler);
    protectedApp.get('/auth/me', meHandler);
    protectedApp.get('/auth/sessions', listSessionsHandler);
    protectedApp.delete('/auth/sessions/:id', deleteSessionHandler);

    protectedApp.get('/enquiries', listEnquiriesHandler);
    protectedApp.get('/enquiries/:id', getEnquiryDetailHandler);

    protectedApp.get('/site-visits', listSiteVisitsHandler);
    protectedApp.get('/site-visits/:id', getSiteVisitDetailHandler);

    protectedApp.get('/profile', getProfileHandler);
    protectedApp.patch('/profile', updateProfileHandler);
    protectedApp.post('/profile/email/send-otp', emailChangeSendOtpHandler);
    protectedApp.post('/profile/email/verify-otp', emailChangeVerifyOtpHandler);
  });
}
