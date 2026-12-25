import type { FastifyInstance } from 'fastify';
import { CUSTOMER_ENQUIRY_ROUTE_RATE_LIMIT } from './customer-enquiry.constants.js';
import {
  resendEnquiryOtpHandler,
  resendSiteVisitOtpHandler,
  sendEnquiryOtpHandler,
  sendSiteVisitOtpHandler,
  verifyEnquiryOtpHandler,
  verifySiteVisitOtpHandler,
} from './customer-enquiry.controller.js';

/**
 * Public customer enquiry & site visit request endpoints with mandatory Email OTP (CP-03).
 */
export async function customerEnquiryRoutes(app: FastifyInstance): Promise<void> {
  const rateLimitConfig = { config: { rateLimit: CUSTOMER_ENQUIRY_ROUTE_RATE_LIMIT } };

  app.post('/enquiry/send-otp', rateLimitConfig, sendEnquiryOtpHandler);
  app.post('/enquiry/verify-otp', rateLimitConfig, verifyEnquiryOtpHandler);
  app.post('/enquiry/resend-otp', rateLimitConfig, resendEnquiryOtpHandler);

  app.post('/site-visit/send-otp', rateLimitConfig, sendSiteVisitOtpHandler);
  app.post('/site-visit/verify-otp', rateLimitConfig, verifySiteVisitOtpHandler);
  app.post('/site-visit/resend-otp', rateLimitConfig, resendSiteVisitOtpHandler);
}
