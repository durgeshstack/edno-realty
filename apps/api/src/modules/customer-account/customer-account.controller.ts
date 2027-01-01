import type { FastifyReply, FastifyRequest } from 'fastify';
import { isProduction } from '../../config/env.js';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import {
  CUSTOMER_COOKIE_NAME,
  CUSTOMER_SESSION_TTL_DAYS,
} from './customer-account.constants.js';
import {
  changeEmailSendOtpSchema,
  customerLoginSendOtpSchema,
  customerResendOtpSchema,
  customerVerifyOtpSchema,
  idParamSchema,
  listEnquiriesQuerySchema,
  listSiteVisitsQuerySchema,
  updateCustomerProfileSchema,
} from './customer-account.schema.js';
import {
  getCustomerEnquiries,
  getCustomerEnquiryDetail,
  getCustomerMe,
  getCustomerProfile,
  getCustomerSiteVisitDetail,
  getCustomerSiteVisits,
  listCustomerSessions,
  logoutAllSessions,
  logoutCurrentSession,
  resendLoginOtp,
  revokeSpecificCustomerSession,
  sendEmailChangeOtp,
  sendLoginOtp,
  updateCustomerProfile,
  verifyEmailChangeOtp,
  verifyLoginOtp,
} from './customer-account.service.js';

function getUserAgent(req: FastifyRequest): string | null {
  return typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : null;
}

function setCustomerCookie(reply: FastifyReply, token: string): void {
  reply.setCookie(CUSTOMER_COOKIE_NAME, token, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: isProduction,
    maxAge: CUSTOMER_SESSION_TTL_DAYS * 86400,
  });
}

function clearCustomerCookie(reply: FastifyReply): void {
  reply.clearCookie(CUSTOMER_COOKIE_NAME, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: isProduction,
  });
}

export async function loginSendOtpHandler(request: FastifyRequest, reply: FastifyReply) {
  const input = parseOrThrow(customerLoginSendOtpSchema, request.body);
  const data = await sendLoginOtp(input.email, request.ip);
  return sendSuccess(reply, data, data.message);
}

export async function loginVerifyOtpHandler(request: FastifyRequest, reply: FastifyReply) {
  const input = parseOrThrow(customerVerifyOtpSchema, request.body);
  const data = await verifyLoginOtp(input.otp_token, input.otp, request.ip, getUserAgent(request));
  setCustomerCookie(reply, data.token);
  return sendSuccess(reply, data, data.message);
}

export async function loginResendOtpHandler(request: FastifyRequest, reply: FastifyReply) {
  const input = parseOrThrow(customerResendOtpSchema, request.body);
  const data = await resendLoginOtp(input.otp_token, request.ip);
  return sendSuccess(reply, data, data.message);
}

export async function logoutHandler(request: FastifyRequest, reply: FastifyReply) {
  const data = await logoutCurrentSession(request.customer!, request.ip, getUserAgent(request));
  clearCustomerCookie(reply);
  return sendSuccess(reply, data, data.message);
}

export async function logoutAllHandler(request: FastifyRequest, reply: FastifyReply) {
  const data = await logoutAllSessions(request.customer!, request.ip, getUserAgent(request));
  clearCustomerCookie(reply);
  return sendSuccess(reply, data, data.message);
}

export async function meHandler(request: FastifyRequest, reply: FastifyReply) {
  const data = await getCustomerMe(request.customer!);
  return sendSuccess(reply, data, 'Customer session retrieved');
}

export async function listSessionsHandler(request: FastifyRequest, reply: FastifyReply) {
  const data = await listCustomerSessions(request.customer!);
  return sendSuccess(reply, data, 'Active sessions retrieved');
}

export async function deleteSessionHandler(request: FastifyRequest, reply: FastifyReply) {
  const { id } = parseOrThrow(idParamSchema, request.params);
  const data = await revokeSpecificCustomerSession(request.customer!, id);
  return sendSuccess(reply, data, data.message);
}

export async function listEnquiriesHandler(request: FastifyRequest, reply: FastifyReply) {
  const query = parseOrThrow(listEnquiriesQuerySchema, request.query);
  const data = await getCustomerEnquiries(request.customer!, query);
  return sendSuccess(reply, data, 'Enquiries retrieved');
}

export async function getEnquiryDetailHandler(request: FastifyRequest, reply: FastifyReply) {
  const { id } = parseOrThrow(idParamSchema, request.params);
  const data = await getCustomerEnquiryDetail(request.customer!, id);
  return sendSuccess(reply, data, 'Enquiry detail retrieved');
}

export async function listSiteVisitsHandler(request: FastifyRequest, reply: FastifyReply) {
  const query = parseOrThrow(listSiteVisitsQuerySchema, request.query);
  const data = await getCustomerSiteVisits(request.customer!, query);
  return sendSuccess(reply, data, 'Site visits retrieved');
}

export async function getSiteVisitDetailHandler(request: FastifyRequest, reply: FastifyReply) {
  const { id } = parseOrThrow(idParamSchema, request.params);
  const data = await getCustomerSiteVisitDetail(request.customer!, id);
  return sendSuccess(reply, data, 'Site visit detail retrieved');
}

export async function getProfileHandler(request: FastifyRequest, reply: FastifyReply) {
  const data = await getCustomerProfile(request.customer!);
  return sendSuccess(reply, data, 'Profile retrieved');
}

export async function updateProfileHandler(request: FastifyRequest, reply: FastifyReply) {
  const input = parseOrThrow(updateCustomerProfileSchema, request.body);
  const data = await updateCustomerProfile(
    request.customer!,
    input,
    request.ip,
    getUserAgent(request),
  );
  return sendSuccess(reply, data, data.message);
}

export async function emailChangeSendOtpHandler(request: FastifyRequest, reply: FastifyReply) {
  const input = parseOrThrow(changeEmailSendOtpSchema, request.body);
  const data = await sendEmailChangeOtp(request.customer!, input.new_email, request.ip);
  return sendSuccess(reply, data, data.message);
}

export async function emailChangeVerifyOtpHandler(request: FastifyRequest, reply: FastifyReply) {
  const input = parseOrThrow(customerVerifyOtpSchema, request.body);
  const data = await verifyEmailChangeOtp(
    request.customer!,
    input.otp_token,
    input.otp,
    request.ip,
    getUserAgent(request),
  );
  return sendSuccess(reply, data, data.message);
}
