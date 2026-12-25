import { z } from 'zod';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { ValidationError } from '../../core/errors/index.js';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import { resolvePartnerScope } from '../partner-dashboard/partner-dashboard.service.js';
import {
  checkReferralCodeAvailability,
  downloadPartnerKycDoc,
  getPartnerProfile,
  reuploadPartnerKycDoc,
  resendPartnerVerificationOtp,
  sendPartnerEmailChangeOtp,
  sendPartnerMobileChangeOtp,
  updatePartnerBankDetails,
  updatePartnerBasicInfo,
  updatePartnerBusinessInfo,
  updatePartnerReferralCode,
  verifyPartnerEmailChangeOtp,
  verifyPartnerMobileChangeOtp,
  type KycDocType,
} from './partner-profile.service.js';

const basicSchema = z.object({
  name: z.string().trim().min(2).max(100),
});

const emailSendOtpSchema = z.object({
  new_email: z.string().trim().email().max(150),
});

const emailVerifyOtpSchema = z.object({
  new_email: z.string().trim().email().max(150),
  otp: z.string().trim().regex(/^\d{6}$/, 'OTP must be 6 digits'),
});

const mobileSendOtpSchema = z.object({
  new_mobile: z.string().trim().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number'),
});

const mobileVerifyOtpSchema = z.object({
  new_mobile: z.string().trim().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number'),
  otp: z.string().trim().regex(/^\d{6}$/, 'OTP must be 6 digits'),
});

const businessSchema = z.object({
  business_name: z.string().trim().min(2).max(200).optional(),
  gstin: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, 'Enter a valid 15-character GSTIN')
    .optional(),
  business_address: z.string().trim().max(500).optional(),
  rera_agent_number: z.string().trim().max(100).optional(),
});

const bankSchema = z.object({
  bank_name: z.string().trim().min(2).max(100),
  account_holder: z.string().trim().min(2).max(100),
  account_number: z.string().trim().regex(/^\d{9,18}$/, 'Account number must be 9 to 18 digits'),
  ifsc: z.string().trim().toUpperCase().regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, 'Invalid IFSC code'),
});

const docTypeParamSchema = z.object({
  docType: z.enum(['pan_card', 'aadhaar_id', 'business_proof', 'rera_cert']),
});

const referralCheckQuerySchema = z.object({
  code: z.string().trim().min(1),
});

const referralUpdateSchema = z.object({
  new_referral_code: z.string().trim().min(6).max(12),
});

const resendSchema = z.object({
  type: z.enum(['email', 'mobile']),
});

export async function partnerProfileRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('partner')];

  app.get('/', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    return sendSuccess(reply, await getPartnerProfile(scope), 'Partner profile retrieved');
  });

  app.patch('/basic', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    const body = parseOrThrow(basicSchema, request.body ?? {});
    const actorUserId = Number(request.authUser!.sub) || scope.id;
    return sendSuccess(reply, await updatePartnerBasicInfo(scope, actorUserId, body.name), 'Profile updated');
  });

  app.post('/email/send-otp', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    const body = parseOrThrow(emailSendOtpSchema, request.body ?? {});
    return sendSuccess(reply, await sendPartnerEmailChangeOtp(scope, body.new_email), 'OTP sent');
  });

  app.post('/email/verify-otp', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    const body = parseOrThrow(emailVerifyOtpSchema, request.body ?? {});
    const actorUserId = Number(request.authUser!.sub) || scope.id;
    return sendSuccess(
      reply,
      await verifyPartnerEmailChangeOtp(scope, actorUserId, body.new_email, body.otp),
      'Email updated',
    );
  });

  app.post('/mobile/send-otp', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    const body = parseOrThrow(mobileSendOtpSchema, request.body ?? {});
    return sendSuccess(reply, await sendPartnerMobileChangeOtp(scope, body.new_mobile), 'OTP sent');
  });

  app.post('/mobile/verify-otp', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    const body = parseOrThrow(mobileVerifyOtpSchema, request.body ?? {});
    const actorUserId = Number(request.authUser!.sub) || scope.id;
    return sendSuccess(
      reply,
      await verifyPartnerMobileChangeOtp(scope, actorUserId, body.new_mobile, body.otp),
      'Mobile updated',
    );
  });

  app.patch('/business', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    const body = parseOrThrow(businessSchema, request.body ?? {});
    const actorUserId = Number(request.authUser!.sub) || scope.id;
    return sendSuccess(reply, await updatePartnerBusinessInfo(scope, actorUserId, body), 'Business info updated');
  });

  app.patch('/bank', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    const body = parseOrThrow(bankSchema, request.body ?? {});
    const actorUserId = Number(request.authUser!.sub) || scope.id;
    return sendSuccess(reply, await updatePartnerBankDetails(scope, actorUserId, body), 'Bank details updated');
  });

  app.post('/kyc/:docType/reupload', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    const { docType } = parseOrThrow(docTypeParamSchema, request.params);
    const actorUserId = Number(request.authUser!.sub) || scope.id;
    const part = await request.file();
    if (!part) {
      throw new ValidationError('File is required.');
    }
    const buffer = await part.toBuffer();
    return sendSuccess(
      reply,
      await reuploadPartnerKycDoc(scope, actorUserId, docType as KycDocType, {
        filename: part.filename,
        mimetype: part.mimetype,
        buffer,
      }),
      'Document uploaded',
    );
  });

  app.get('/kyc/:docType/download', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    const { docType } = parseOrThrow(docTypeParamSchema, request.params);
    const actorUserId = Number(request.authUser!.sub) || scope.id;
    return sendSuccess(
      reply,
      await downloadPartnerKycDoc(scope, actorUserId, docType as KycDocType),
      'KYC download URL generated',
    );
  });

  app.get('/referral-code/check', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    const { code } = parseOrThrow(referralCheckQuerySchema, request.query ?? {});
    return sendSuccess(reply, await checkReferralCodeAvailability(scope, code), 'Referral code checked');
  });

  app.patch('/referral-code', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    const body = parseOrThrow(referralUpdateSchema, request.body ?? {});
    const actorUserId = Number(request.authUser!.sub) || scope.id;
    return sendSuccess(
      reply,
      await updatePartnerReferralCode(scope, actorUserId, body.new_referral_code),
      'Referral code updated',
    );
  });

  app.post('/resend-verification', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    const body = parseOrThrow(resendSchema, request.body ?? {});
    return sendSuccess(reply, await resendPartnerVerificationOtp(scope, body.type), 'Verification OTP sent');
  });
}
