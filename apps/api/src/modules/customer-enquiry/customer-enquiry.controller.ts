import type { FastifyReply, FastifyRequest } from 'fastify';
import { isProduction } from '../../config/env.js';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import {
  CUSTOMER_COOKIE_NAME,
  CUSTOMER_SESSION_TTL_DAYS,
} from './customer-enquiry.constants.js';
import {
  enquirySendOtpSchema,
  resendOtpSchema,
  siteVisitSendOtpSchema,
  verifyOtpSchema,
} from './customer-enquiry.schema.js';
import {
  resendEnquiryOtp,
  resendSiteVisitOtp,
  sendEnquiryOtp,
  sendSiteVisitOtp,
  verifyEnquiryOtp,
  verifySiteVisitOtp,
} from './customer-enquiry.service.js';

function setCustomerSessionCookie(reply: FastifyReply, token: string): void {
  reply.setCookie(CUSTOMER_COOKIE_NAME, token, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: isProduction,
    maxAge: CUSTOMER_SESSION_TTL_DAYS * 86400,
  });
}

export async function sendEnquiryOtpHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const input = parseOrThrow(enquirySendOtpSchema, request.body);
  const data = await sendEnquiryOtp(input, request.ip);
  return sendSuccess(reply, data, data.message);
}

export async function verifyEnquiryOtpHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const input = parseOrThrow(verifyOtpSchema, request.body);
  const ua = typeof request.headers['user-agent'] === 'string' ? request.headers['user-agent'] : null;
  const data = await verifyEnquiryOtp(input.otp_token, input.otp, request.ip, ua);
  setCustomerSessionCookie(reply, data.customer_session_token);
  return sendSuccess(reply, data, data.message);
}

export async function resendEnquiryOtpHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const input = parseOrThrow(resendOtpSchema, request.body);
  const data = await resendEnquiryOtp(input.otp_token, request.ip);
  return sendSuccess(reply, data, data.message);
}

export async function sendSiteVisitOtpHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const input = parseOrThrow(siteVisitSendOtpSchema, request.body);
  const data = await sendSiteVisitOtp(input, request.ip);
  return sendSuccess(reply, data, data.message);
}

export async function verifySiteVisitOtpHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const input = parseOrThrow(verifyOtpSchema, request.body);
  const ua = typeof request.headers['user-agent'] === 'string' ? request.headers['user-agent'] : null;
  const data = await verifySiteVisitOtp(input.otp_token, input.otp, request.ip, ua);
  setCustomerSessionCookie(reply, data.customer_session_token);
  return sendSuccess(reply, data, data.message);
}

export async function resendSiteVisitOtpHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const input = parseOrThrow(resendOtpSchema, request.body);
  const data = await resendSiteVisitOtp(input.otp_token, request.ip);
  return sendSuccess(reply, data, data.message);
}
