import type { FastifyInstance } from 'fastify';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import {
  resendVerificationSchema,
  sendLoginEmailOtpSchema,
  updateCompanyInfoSchema,
  updateContactDetailsSchema,
  verifyLoginEmailOtpSchema,
} from './builder-profile.schema.js';
import {
  downloadBuilderAgreement,
  getBuilderMappedCitiesList,
  getBuilderProfile,
  resendBuilderEmailVerification,
  resolveBuilderScope,
  sendBuilderLoginEmailOtp,
  updateBuilderCompanyInfo,
  updateBuilderContactDetails,
  verifyBuilderLoginEmailOtp,
} from './builder-profile.service.js';

export async function builderProfileRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', authenticate);
  app.addHook('preHandler', requireRoles('builder'));

  app.get('/', async (request, reply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const data = await getBuilderProfile(scope);
    return sendSuccess(reply, data);
  });

  app.patch('/company', async (request, reply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const rawBody = (request.body ?? {}) as Record<string, unknown>;
    const body = parseOrThrow(updateCompanyInfoSchema, rawBody);
    const data = await updateBuilderCompanyInfo(scope, rawBody, body, {
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'],
    });
    return sendSuccess(reply, data);
  });

  app.patch('/contacts', async (request, reply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const body = parseOrThrow(updateContactDetailsSchema, request.body);
    const data = await updateBuilderContactDetails(scope, body, {
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'],
    });
    return sendSuccess(reply, data);
  });

  app.post('/login-email/send-otp', async (request, reply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const body = parseOrThrow(sendLoginEmailOtpSchema, request.body);
    const data = await sendBuilderLoginEmailOtp(scope, body.new_login_email);
    return sendSuccess(reply, data);
  });

  app.post('/login-email/verify-otp', async (request, reply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const body = parseOrThrow(verifyLoginEmailOtpSchema, request.body);
    const data = await verifyBuilderLoginEmailOtp(scope, body.new_login_email, body.otp, {
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'],
    });
    return sendSuccess(reply, data);
  });

  app.get('/agreement/download', async (request, reply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const data = await downloadBuilderAgreement(scope, {
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'],
    });
    return sendSuccess(reply, data);
  });

  app.get('/mapped-cities', async (request, reply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const data = await getBuilderMappedCitiesList(scope);
    return sendSuccess(reply, data);
  });

  app.post('/resend-verification', async (request, reply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    parseOrThrow(resendVerificationSchema, request.body ?? {});
    const data = await resendBuilderEmailVerification(scope);
    return sendSuccess(reply, data);
  });
}
