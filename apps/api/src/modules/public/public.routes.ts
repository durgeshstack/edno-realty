import crypto from 'node:crypto';
import { z } from 'zod';
import {
  bankAccountNumberSchema,
  indianIfscSchema,
  indianMobileSchema,
  indianPanSchema,
  optionalIndianGstinSchema,
} from '@real-estate/validation';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { env, isProduction } from '../../config/env.js';
import { db, withTransaction } from '../../core/database/index.js';
import { emailService, emailTemplates, getAppBaseUrl } from '../../core/email/index.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../core/errors/index.js';
import { logger } from '../../core/logger/index.js';
import {
  cacheDelete,
  cacheGet,
  cacheInvalidatePattern,
  cacheSet,
  REDIS_TTL,
} from '../../core/redis/index.js';
import { hashPassword } from '../../core/security/index.js';
import { storageService } from '../../core/storage/index.js';
import { sendCreated, sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';

const earlyAccessSchema = z.object({
  role: z.enum(['customer', 'builder', 'partner']),
  full_name: z.string().trim().min(2, 'Full name is required').max(200),
  email: z.string().trim().email('Valid email is required').max(255),
  contact_email: z.string().trim().email('Valid contact email is required').max(255).optional(),
  phone: z.string().trim().max(20).optional().default(''),
  city_id: z.coerce.number().int().positive().optional(),
  city_ids: z.array(z.coerce.number().int().positive()).optional(),
  company_name: z.string().trim().max(200).optional().default(''),
  builder_type: z
    .enum(['international', 'national', 'regional', 'local'])
    .optional()
    .default('local'),
  gstin: z.string().trim().max(15).optional().default(''),
  pan: z.string().trim().max(10).optional().default(''),
  rera_number: z.string().trim().max(100).optional().default(''),
  notes: z.string().trim().max(1000).optional().default(''),
});

const sendOtpSchema = z.object({
  email: z.string().trim().email().max(255),
  name: z.string().trim().max(200).optional().default('Partner'),
});

const verifyOtpSchema = z.object({
  email: z.string().trim().email().max(255),
  otp: z.string().trim().regex(/^\d{6}$/, 'OTP must be 6 digits'),
});

const submitPartnerSchema = z.object({
  category: z.enum(['professional', 'individual']),
  name: z.string().trim().min(2).max(200),
  email: z.string().trim().email().max(255),
  mobile: z.string().trim().regex(/^\d{10}$/, 'Mobile must be 10 digits'),
  business_name: z.string().trim().max(255).optional().default(''),
  gstin: z.string().trim().max(32).optional().default(''),
  business_address: z.string().trim().max(500).optional().default(''),
  rera_agent_number: z.string().trim().max(100).optional().default(''),
  pan: z.string().trim().regex(/^[A-Z]{5}[0-9]{4}[A-Z]$/, 'Invalid PAN format'),
  kyc_documents: z
    .array(
      z.object({
        key: z.string(),
        label: z.string(),
        file_name: z.string(),
        uploaded: z.boolean(),
      }),
    )
    .optional()
    .default([]),
  bank_account_name: z.string().trim().min(2).max(150),
  bank_account_number: z.string().trim().min(6).max(30),
  bank_ifsc: z.string().trim().regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, 'Invalid IFSC format'),
  bank_name: z.string().trim().min(2).max(150),
  city_ids: z.array(z.coerce.number().int().positive()).min(1, 'Select at least 1 city'),
});

function normalizeMobile(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10) return digits;
  if (digits.length > 10) return digits.slice(-10);
  return null;
}

async function invalidateDashboard(): Promise<void> {
  try {
    await cacheInvalidatePattern('dashboard:super_admin:*');
  } catch (err) {
    logger.warn({ err }, 'Failed to invalidate dashboard cache');
  }
}

export function signMediaFileUrl(fileId: string, ttlSeconds = 3600): string {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const sig = crypto
    .createHmac('sha256', env.JWT_ACCESS_SECRET)
    .update(`${fileId}:${exp}`)
    .digest('hex');
  return `/api/v1/public/media/${fileId}?exp=${exp}&sig=${sig}`;
}

export async function publicRoutes(app: FastifyInstance): Promise<void> {
  app.get('/media/:fileId', async (request, reply) => {
    const { fileId } = parseOrThrow(
      z.object({ fileId: z.string().uuid() }),
      request.params,
    );
    const { exp, sig } = parseOrThrow(
      z.object({
        exp: z.coerce.number().int().positive(),
        sig: z.string().min(16),
      }),
      request.query,
    );

    if (Math.floor(Date.now() / 1000) > exp) {
      throw new ForbiddenError('Media link has expired.');
    }

    const expected = crypto
      .createHmac('sha256', env.JWT_ACCESS_SECRET)
      .update(`${fileId}:${exp}`)
      .digest('hex');

    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      throw new ForbiddenError('Invalid media signature.');
    }

    const file = await storageService.downloadFile(fileId);
    const safeName = file.originalName.replace(/[\r\n"\\\/]+/g, '_').trim() || 'file';
    const unsafeInlineMime = /^(text\/html|application\/xhtml\+xml|image\/svg\+xml|text\/javascript|application\/javascript|application\/xml|text\/xml)$/i.test(
      file.mimeType,
    );
    const disposition = unsafeInlineMime ? 'attachment' : 'inline';
    const frameAncestors = isProduction
      ? "frame-ancestors 'self' https://ednorealty.com https://*.ednorealty.com"
      : "frame-ancestors 'self' http://localhost:3000 https://ednorealty.com https://*.ednorealty.com";
    return reply
      .removeHeader('X-Frame-Options')
      .header('Content-Type', file.mimeType)
      .header('X-Content-Type-Options', 'nosniff')
      .header('Content-Disposition', `${disposition}; filename="${safeName}"`)
      .header('Cross-Origin-Resource-Policy', 'cross-origin')
      .header('Content-Security-Policy', frameAncestors)
      .header('Cache-Control', 'private, max-age=300')
      .send(file.buffer);
  });
  app.get(
    '/cities',
    {
      schema: {
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              message: { type: 'string' },
              data: {
                type: 'object',
                properties: {
                  cities: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        id: { type: 'number' },
                        name: { type: 'string' },
                        state_code: { type: 'string' },
                        state_name: { type: 'string' },
                      },
                    },
                  },
                  stats: {
                    type: 'object',
                    properties: {
                      cities: { type: 'number' },
                      builders: { type: 'number' },
                      projects: { type: 'number' },
                      partners: { type: 'number' },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
    async (_req: FastifyRequest, reply: FastifyReply) => {
      const cacheKey = 'public:cities_stats';
      const cached = await cacheGet<{
        cities: Array<{ id: number; name: string; state_code: string; state_name: string }>;
        stats: { cities: number; builders: number; projects: number; partners: number };
      }>(cacheKey);
      if (cached) {
        return sendSuccess(reply, cached, 'Public cities and stats retrieved');
      }

      const [cityRows, buildersCount, projectsCount, partnersCount] = await Promise.all([
        db('cities as c')
          .leftJoin('states as s', 's.id', 'c.state_id')
          .where('c.status', 'active')
          .whereNull('c.deleted_at')
          .select('c.id', 'c.name', 's.code as state_code', 's.name as state_name')
          .orderBy('c.name', 'asc'),
        db('builders').where({ status: 'active' }).whereNull('deleted_at').count('* as c').first(),
        db('projects').where({ status: 'published' }).whereNull('deleted_at').count('* as c').first(),
        db('partners').where({ status: 'approved' }).whereNull('deleted_at').count('* as c').first(),
      ]);

      const payload = {
        cities: cityRows.map((c) => ({
          id: Number(c.id),
          name: String(c.name),
          state_code: String(c.state_code ?? 'IN'),
          state_name: String(c.state_name ?? ''),
        })),
        stats: {
          cities: cityRows.length,
          builders: Number(buildersCount?.c ?? 0),
          projects: Number(projectsCount?.c ?? 0),
          partners: Number(partnersCount?.c ?? 0),
        },
      };

      await cacheSet(cacheKey, payload, REDIS_TTL.SHORT);
      return sendSuccess(reply, payload, 'Public cities and stats retrieved');
    },
  );

  app.post(
    '/early-access',
    { config: { rateLimit: { max: 10, timeWindow: '15 minutes' } } },
    async (request: FastifyRequest, reply: FastifyReply) => {
    const input = parseOrThrow(earlyAccessSchema, request.body);
    const cleanEmail = input.email.toLowerCase();
    const cleanMobile = normalizeMobile(input.phone);

    const outcome = await withTransaction(async (trx) => {
      let targetCityId = input.city_id;
      if (targetCityId) {
        const city = await trx('cities')
          .where({ id: targetCityId, status: 'active' })
          .whereNull('deleted_at')
          .first();
        if (!city) throw new ValidationError('Selected city is not active or does not exist');
      } else {
        const defaultCity = await trx('cities')
          .where({ status: 'active' })
          .whereNull('deleted_at')
          .orderBy('id', 'asc')
          .first();
        if (!defaultCity) throw new ValidationError('No active city is configured yet');
        targetCityId = Number(defaultCity.id);
      }

      if (input.role === 'customer') {
        const parts = input.full_name.trim().split(/\s+/);
        const firstName = parts[0] ?? input.full_name;
        const lastName = parts.slice(1).join(' ');

        let existingCustomer = await trx('customers')
          .whereRaw('LOWER(email) = ?', [cleanEmail])
          .whereNull('deleted_at')
          .first();

        if (!existingCustomer && cleanMobile) {
          existingCustomer = await trx('customers')
            .where({ mobile: cleanMobile })
            .whereNull('deleted_at')
            .first();
        }

        let customerId: number;
        if (existingCustomer) {
          customerId = Number(existingCustomer.id);
        } else {
          const maxCus = await trx('customers').max('id as max_id').first();
          const cusCode = `CUS${String(Number(maxCus?.max_id ?? 0) + 1).padStart(4, '0')}`;
          const [insertedCustomer] = await trx('customers')
            .insert({
              customer_code: cusCode,
              first_name: firstName,
              last_name: lastName || null,
              email: cleanEmail,
              mobile: cleanMobile,
              email_verified: false,
              mobile_verified: false,
              city_id: targetCityId,
              source: 'portal',
              attribution_type: 'company',
              consent_given: true,
              consent_at: trx.fn.now(),
              consent_ip: request.ip,
              status: 'active',
            })
            .returning<{ id: number }[]>('id');
          customerId = Number(insertedCustomer?.id);
        }

        const maxLead = await trx('leads').max('id as max_id').first();
        const nextLeadNum = Number(maxLead?.max_id ?? 0) + 1;
        const year = new Date().getFullYear();
        const leadCode = `LD-${year}-${String(nextLeadNum).padStart(4, '0')}`;

        const [insertedLead] = await trx('leads')
          .insert({
            lead_code: leadCode,
            customer_id: customerId,
            city_id: targetCityId,
            source: 'portal',
            status: 'new',
            attribution_type: 'company',
            notes: input.notes || 'Submitted via public landing page',
          })
          .returning<{ id: number }[]>('id');

        const leadId = Number(insertedLead?.id);
        await trx('audit_logs').insert({
          user_type: 'customer',
          user_id: customerId,
          entity_type: 'lead',
          entity_id: leadId,
          action: 'create',
          old_value: null,
          new_value: JSON.stringify({
            lead_code: leadCode,
            email: cleanEmail,
            summary: `Customer inquiry ${leadCode} from ${input.full_name}`,
          }),
          ip_address: request.ip,
          user_agent: request.headers['user-agent'] ?? null,
        });

        return {
          role: 'customer' as const,
          entity_id: leadId,
          reference_code: leadCode,
          inviteToken: null as string | null,
          builderCode: null as string | null,
        };
      }

      if (input.role === 'builder') {
        const dup = await trx('builders')
          .whereRaw('LOWER(login_email) = ?', [cleanEmail])
          .whereNull('deleted_at')
          .first();
        if (dup) throw new ConflictError('A builder with this email is already registered');

        const maxRow = await trx('builders').max('id as max_id').first();
        const nextNum = Number(maxRow?.max_id ?? 0) + 1;
        const builderCode = `BLD${String(nextNum).padStart(4, '0')}`;
        const passwordHash = await hashPassword(crypto.randomBytes(24).toString('hex'));
        const inviteToken = crypto.randomBytes(24).toString('hex');
        const now = new Date();
        const expiresAt = new Date(now.getTime() + 48 * 3600 * 1000);
        const builderName = input.company_name.trim() || input.full_name;

        const [insertedBuilder] = await trx('builders')
          .insert({
            builder_code: builderCode,
            name: builderName,
            type: input.builder_type ?? 'local',
            gstin: input.gstin ? input.gstin.toUpperCase() : null,
            pan: input.pan ? input.pan.toUpperCase() : null,
            rera_number: input.rera_number ? input.rera_number.trim() : null,
            authorized_contact: input.full_name,
            contact_mobile: cleanMobile,
            contact_email: (input.contact_email ?? cleanEmail).toLowerCase(),
            login_email: cleanEmail,
            password_hash: passwordHash,
            status: 'pending_setup',
            twofa_enabled: false,
            invite_sent_at: now,
            invite_expires_at: expiresAt,
            invite_resends: 0,
            invite_token: inviteToken,
          })
          .returning<{ id: number }[]>('id');

        const builderId = Number(insertedBuilder?.id);
        const targetCityIds =
          input.city_ids && input.city_ids.length > 0
            ? Array.from(new Set(input.city_ids))
            : [targetCityId];
        for (const cid of targetCityIds) {
          await trx('builder_city_mappings')
            .insert({ builder_id: builderId, city_id: cid, status: 'active' })
            .onConflict(['builder_id', 'city_id'])
            .ignore();
        }

        await trx('audit_logs').insert({
          user_type: 'builder',
          user_id: builderId,
          entity_type: 'builder',
          entity_id: builderId,
          action: 'create',
          old_value: null,
          new_value: JSON.stringify({
            builder_code: builderCode,
            name: builderName,
            summary: `Public builder registration "${builderName}" (${builderCode})`,
          }),
          ip_address: request.ip,
          user_agent: request.headers['user-agent'] ?? null,
        });

        return {
          role: 'builder' as const,
          entity_id: builderId,
          reference_code: builderCode,
          inviteToken,
          builderCode,
        };
      }

      // role === 'partner'
      const dupPartner = await trx('partners')
        .whereNull('deleted_at')
        .andWhere((qb) => {
          qb.whereRaw('LOWER(email) = ?', [cleanEmail]);
          if (cleanMobile) qb.orWhere({ mobile: cleanMobile });
        })
        .first();
      if (dupPartner) throw new ConflictError('A partner with this email or phone already exists');

      const dupReq = await trx('partner_registration_requests')
        .where({ status: 'pending' })
        .whereRaw('LOWER(email) = ?', [cleanEmail])
        .first();
      if (dupReq) {
        throw new ConflictError('A pending partner registration with this email already exists');
      }

      const maxReq = await trx('partner_registration_requests').max('id as max_id').first();
      const nextNum = Number(maxReq?.max_id ?? 0) + 1;
      const year = new Date().getFullYear();
      const refCode = `REQ-${year}-${String(nextNum).padStart(4, '0')}`;

      const [insertedReq] = await trx('partner_registration_requests')
        .insert({
          reference_code: refCode,
          name: input.full_name,
          category: input.company_name.trim() ? 'professional' : 'individual',
          email: cleanEmail,
          mobile: cleanMobile ?? '0000000000',
          business_name: input.company_name.trim() || null,
          city_preferences: JSON.stringify([targetCityId]),
          internal_notes: input.notes || 'Submitted via Landing Page early-access form',
          status: 'pending',
        })
        .returning<{ id: number }[]>('id');

      const reqId = Number(insertedReq?.id);
      await trx('audit_logs').insert({
        user_type: 'partner',
        user_id: reqId,
        entity_type: 'partner',
        entity_id: reqId,
        action: 'create',
        old_value: null,
        new_value: JSON.stringify({
          reference_code: refCode,
          email: cleanEmail,
          summary: `Public partner request ${refCode} (${input.full_name})`,
        }),
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });

      return {
        role: 'partner' as const,
        entity_id: reqId,
        reference_code: refCode,
        inviteToken: null as string | null,
        builderCode: null as string | null,
      };
    });

    await invalidateDashboard();

    const appUrl = getAppBaseUrl();
    if (outcome.role === 'builder' && outcome.inviteToken && outcome.builderCode) {
      await emailService.queueEmailSafe({
        to: cleanEmail,
        ...emailTemplates.builderInvite({
          name: input.full_name,
          builderCode: outcome.builderCode,
          loginEmail: cleanEmail,
          inviteUrl: `${appUrl}/builder-invite/${outcome.inviteToken}`,
          loginUrl: `${appUrl}/builders`,
          expiresHours: 48,
        }),
        metadata: { builderId: outcome.entity_id, builderCode: outcome.builderCode },
      });
    } else {
      await emailService.queueEmailSafe({
        to: cleanEmail,
        ...emailTemplates.notification({
          title:
            outcome.role === 'customer'
              ? `Thank you for contacting ${appUrl}`
              : 'Partner Application Received',
          message: `Hi ${input.full_name}, we have received your request (Reference: ${outcome.reference_code}). Our team will reach out shortly.`,
        }),
        metadata: { referenceCode: outcome.reference_code, role: outcome.role },
      });
    }

    return sendCreated(
      reply,
      {
        reference_code: outcome.reference_code,
        role: outcome.role,
        entity_id: outcome.entity_id,
      },
      'Request submitted successfully',
    );
  });

  app.post(
    '/partner-registration/send-otp',
    { config: { rateLimit: { max: 5, timeWindow: '15 minutes' } } },
    async (request: FastifyRequest, reply: FastifyReply) => {
    const input = parseOrThrow(sendOtpSchema, request.body);
    const cleanEmail = input.email.toLowerCase();
    const otp = String(crypto.randomInt(100000, 999999));

    await cacheSet(`partner-reg-otp:${cleanEmail}`, otp, 600);
    await cacheDelete(`partner-reg-otp-attempts:${cleanEmail}`);
    await cacheDelete(`partner-reg-otp-verified:${cleanEmail}`);

    await emailService.queueEmailSafe({
      to: cleanEmail,
      ...emailTemplates.emailChangeOtp({
        name: input.name || 'Partner',
        code: otp,
        expiresMinutes: 10,
      }),
      metadata: { purpose: 'partner_registration_otp', email: cleanEmail },
    });

    return sendSuccess(reply, { sent: true, expires_in_seconds: 600 }, 'OTP sent to your email');
  });

  app.post(
    '/partner-registration/verify-otp',
    { config: { rateLimit: { max: 10, timeWindow: '15 minutes' } } },
    async (request: FastifyRequest, reply: FastifyReply) => {
    const input = parseOrThrow(verifyOtpSchema, request.body);
    const cleanEmail = input.email.toLowerCase();
    const expectedOtp = await cacheGet<string>(`partner-reg-otp:${cleanEmail}`);

    if (!expectedOtp) {
      throw new BadRequestError('OTP has expired or was not requested. Please resend OTP.');
    }

    const expectedBuf = Buffer.from(String(expectedOtp));
    const receivedBuf = Buffer.from(input.otp);
    const isMatch =
      expectedBuf.length === receivedBuf.length &&
      crypto.timingSafeEqual(expectedBuf, receivedBuf);

    if (!isMatch) {
      const attempts = (await cacheGet<number>(`partner-reg-otp-attempts:${cleanEmail}`)) ?? 0;
      const nextAttempts = attempts + 1;
      if (nextAttempts >= 5) {
        await cacheDelete(`partner-reg-otp:${cleanEmail}`);
        await cacheDelete(`partner-reg-otp-attempts:${cleanEmail}`);
        throw new BadRequestError('Too many invalid OTP attempts. Please request a new OTP.');
      }
      await cacheSet(`partner-reg-otp-attempts:${cleanEmail}`, nextAttempts, 600);
      throw new BadRequestError('Invalid 6-digit OTP.');
    }

    await cacheDelete(`partner-reg-otp:${cleanEmail}`);
    await cacheDelete(`partner-reg-otp-attempts:${cleanEmail}`);
    await cacheSet(`partner-reg-otp-verified:${cleanEmail}`, true, 1800);

    return sendSuccess(reply, { verified: true }, 'Email verified');
  });

  app.post('/partner-registration/submit', async (request: FastifyRequest, reply: FastifyReply) => {
    const input = parseOrThrow(submitPartnerSchema, request.body);
    const cleanEmail = input.email.toLowerCase();

    const verified = await cacheGet<boolean>(`partner-reg-otp-verified:${cleanEmail}`);
    if (!verified) {
      throw new BadRequestError('Please verify your email OTP before submitting.');
    }

    const created = await withTransaction(async (trx) => {
      const dupPartner = await trx('partners')
        .whereNull('deleted_at')
        .andWhere((qb) => qb.whereRaw('LOWER(email) = ?', [cleanEmail]).orWhere({ mobile: input.mobile }))
        .first();
      if (dupPartner) {
        throw new ConflictError('A partner with this email or mobile is already registered.');
      }

      const dupReq = await trx('partner_registration_requests')
        .where({ status: 'pending' })
        .andWhere((qb) => qb.whereRaw('LOWER(email) = ?', [cleanEmail]).orWhere({ mobile: input.mobile }))
        .first();
      if (dupReq) {
        throw new ConflictError('A pending registration with this email or mobile already exists.');
      }

      for (const cid of Array.from(new Set(input.city_ids))) {
        const city = await trx('cities')
          .where({ id: cid, status: 'active' })
          .whereNull('deleted_at')
          .first();
        if (!city) throw new ValidationError(`Selected city ID ${cid} is not active`);
      }

      const maxReq = await trx('partner_registration_requests').max('id as max_id').first();
      const nextNum = Number(maxReq?.max_id ?? 0) + 1;
      const year = new Date().getFullYear();
      const refCode = `REQ-${year}-${String(nextNum).padStart(4, '0')}`;

      const [inserted] = await trx('partner_registration_requests')
        .insert({
          reference_code: refCode,
          name: input.name,
          category: input.category,
          email: cleanEmail,
          mobile: input.mobile,
          pan: input.pan.toUpperCase(),
          kyc_documents: JSON.stringify(input.kyc_documents),
          bank_account_name: input.bank_account_name,
          bank_account_number: input.bank_account_number,
          bank_ifsc: input.bank_ifsc.toUpperCase(),
          bank_name: input.bank_name,
          otp_verified_at: trx.fn.now(),
          business_name: input.business_name || null,
          gstin: input.gstin || null,
          business_address: input.business_address || null,
          rera_agent_number: input.rera_agent_number || null,
          city_preferences: JSON.stringify(Array.from(new Set(input.city_ids))),
          internal_notes: 'Submitted via public partner registration wizard',
          status: 'pending',
        })
        .returning<{ id: number }[]>('id');

      const reqId = Number(inserted?.id);
      await trx('audit_logs').insert({
        user_type: 'partner',
        user_id: reqId,
        entity_type: 'partner',
        entity_id: reqId,
        action: 'create',
        old_value: null,
        new_value: JSON.stringify({
          reference_code: refCode,
          email: cleanEmail,
          summary: `Partner registration ${refCode} submitted (${input.name})`,
        }),
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });

      return { id: reqId, reference_code: refCode };
    });

    await cacheDelete(`partner-reg-otp-verified:${cleanEmail}`);
    await invalidateDashboard();

    await emailService.queueEmailSafe({
      to: cleanEmail,
      ...emailTemplates.notification({
        title: `Partner Registration Submitted — ${created.reference_code}`,
        message: `Hi ${input.name}, your channel partner application (${created.reference_code}) has been submitted and is under review. You will receive an email once approved.`,
      }),
      metadata: { partnerRequestId: created.id, referenceCode: created.reference_code },
    });

    return sendCreated(reply, created, 'Partner registration submitted');
  });

  const partnerStatusLookupSchema = z.object({
    email: z.string().trim().email('Valid email is required').max(255),
    reference_code: z.string().trim().min(3, 'Reference code is required').max(40),
  });

  const partnerResubmitSchema = z.object({
    email: z.string().trim().email('Valid email is required').max(255),
    reference_code: z.string().trim().min(3, 'Reference code is required').max(40),
    name: z.string().trim().min(2).max(200),
    mobile: indianMobileSchema,
    business_name: z.string().trim().max(255).optional().default(''),
    business_address: z.string().trim().max(500).optional().default(''),
    gstin: optionalIndianGstinSchema,
    rera_agent_number: z.string().trim().max(100).optional().default(''),
    pan: indianPanSchema,
    kyc_documents: z
      .array(
        z.object({
          key: z.string(),
          label: z.string(),
          file_name: z.string(),
          uploaded: z.boolean(),
        }),
      )
      .optional(),
    bank_account_name: z.string().trim().min(2).max(200),
    bank_account_number: bankAccountNumberSchema,
    bank_ifsc: indianIfscSchema,
    bank_name: z.string().trim().min(2).max(150),
  });

  app.post(
    '/partner-registration/status',
    { config: { rateLimit: { max: 15, timeWindow: '15 minutes' } } },
    async (request: FastifyRequest, reply: FastifyReply) => {
    const input = parseOrThrow(partnerStatusLookupSchema, request.body);
    const cleanEmail = input.email.toLowerCase();
    const cleanRef = input.reference_code.toUpperCase();

    const row = await db('partner_registration_requests')
      .whereRaw('LOWER(email) = ?', [cleanEmail])
      .andWhereRaw('UPPER(reference_code) = ?', [cleanRef])
      .orderBy('created_at', 'desc')
      .first();

    if (!row) {
      throw new NotFoundError('No partner application found matching that email and reference code.');
    }

    const status = String(row.status);
    const reqId = Number(row.id);
    const auditRows = (await db('audit_logs')
      .where({ entity_type: 'partner', entity_id: reqId })
      .orderBy('created_at', 'desc')
      .limit(30)
      .select('id', 'action', 'new_value', 'created_at')) as Array<Record<string, unknown>>;

    const history = auditRows.map((a) => {
      const nv =
        typeof a.new_value === 'string'
          ? (JSON.parse(a.new_value) as Record<string, unknown>)
          : ((a.new_value as Record<string, unknown> | null) ?? null);
      return {
        id: Number(a.id),
        action: String(a.action),
        summary: typeof nv?.summary === 'string' ? nv.summary : `Application ${String(a.action)}`,
        reason: typeof nv?.reason === 'string' ? nv.reason : null,
        timestamp:
          a.created_at instanceof Date ? a.created_at.toISOString() : String(a.created_at ?? ''),
      };
    });

    const parsedDocs = Array.isArray(row.kyc_documents)
      ? row.kyc_documents
      : typeof row.kyc_documents === 'string'
        ? (JSON.parse(row.kyc_documents) as Array<Record<string, unknown>>)
        : [];

    return sendSuccess(
      reply,
      {
        id: reqId,
        reference_code: String(row.reference_code ?? cleanRef),
        status,
        rejection_reason: row.rejection_reason ? String(row.rejection_reason) : null,
        reviewed_at: row.reviewed_at instanceof Date ? row.reviewed_at.toISOString() : row.reviewed_at ? String(row.reviewed_at) : null,
        created_at: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at ?? ''),
        can_resubmit: status === 'rejected',
        kyc_documents: parsedDocs,
        history,
        application: {
          name: String(row.name ?? ''),
          category: String(row.category ?? 'individual'),
          email: String(row.email ?? cleanEmail),
          mobile: String(row.mobile ?? ''),
          business_name: row.business_name ? String(row.business_name) : '',
          business_address: row.business_address ? String(row.business_address) : '',
          gstin: row.gstin ? String(row.gstin) : '',
          rera_agent_number: row.rera_agent_number ? String(row.rera_agent_number) : '',
          pan: row.pan ? String(row.pan) : '',
          bank_account_name: row.bank_account_name ? String(row.bank_account_name) : '',
          bank_account_number: row.bank_account_number ? String(row.bank_account_number) : '',
          bank_ifsc: row.bank_ifsc ? String(row.bank_ifsc) : '',
          bank_name: row.bank_name ? String(row.bank_name) : '',
        },
      },
      'Partner application status retrieved',
    );
  });

  app.post('/partner-registration/resubmit', async (request: FastifyRequest, reply: FastifyReply) => {
    const input = parseOrThrow(partnerResubmitSchema, request.body);
    const cleanEmail = input.email.toLowerCase();
    const cleanRef = input.reference_code.toUpperCase();

    const updated = await withTransaction(async (trx) => {
      const existing = await trx('partner_registration_requests')
        .whereRaw('LOWER(email) = ?', [cleanEmail])
        .andWhereRaw('UPPER(reference_code) = ?', [cleanRef])
        .first();
      if (!existing) {
        throw new NotFoundError('No partner application found matching that email and reference code.');
      }
      if (String(existing.status) !== 'rejected') {
        throw new ConflictError(`Only rejected applications can be resubmitted (current status: ${String(existing.status)}).`);
      }

      const dupPartner = await trx('partners')
        .whereNull('deleted_at')
        .andWhere((qb) => qb.whereRaw('LOWER(email) = ?', [cleanEmail]).orWhere({ mobile: input.mobile }))
        .first();
      if (dupPartner) {
        throw new ConflictError('A partner with this email or mobile is already registered.');
      }

      const dupPending = await trx('partner_registration_requests')
        .where({ status: 'pending' })
        .whereNot({ id: existing.id })
        .andWhere((qb) => qb.whereRaw('LOWER(email) = ?', [cleanEmail]).orWhere({ mobile: input.mobile }))
        .first();
      if (dupPending) {
        throw new ConflictError('Another pending registration already exists for this email or mobile.');
      }

      const updatePayload: Record<string, unknown> = {
        name: input.name,
        mobile: input.mobile,
        business_name: input.business_name || null,
        business_address: input.business_address || null,
        gstin: input.gstin || null,
        rera_agent_number: input.rera_agent_number || null,
        pan: input.pan,
        bank_account_name: input.bank_account_name,
        bank_account_number: input.bank_account_number,
        bank_ifsc: input.bank_ifsc,
        bank_name: input.bank_name,
        status: 'pending',
        rejection_reason: null,
        reviewed_by: null,
        reviewed_at: null,
        internal_notes: 'Resubmitted by partner after rejection',
      };
      if (input.kyc_documents && input.kyc_documents.length > 0) {
        updatePayload.kyc_documents = JSON.stringify(input.kyc_documents);
      }

      await trx('partner_registration_requests')
        .where({ id: existing.id })
        .update(updatePayload);

      const updatedDocNames = (input.kyc_documents ?? [])
        .filter((d) => d.uploaded && d.file_name)
        .map((d) => `${d.label}: ${d.file_name}`);

      await trx('audit_logs').insert({
        user_type: 'partner',
        user_id: Number(existing.id),
        entity_type: 'partner',
        entity_id: Number(existing.id),
        action: 'resubmit',
        old_value: JSON.stringify({ status: 'rejected', rejection_reason: existing.rejection_reason }),
        new_value: JSON.stringify({
          reference_code: cleanRef,
          status: 'pending',
          documents: updatedDocNames,
          summary:
            updatedDocNames.length > 0
              ? `Partner application ${cleanRef} resubmitted with updated documents (${updatedDocNames.join(', ')})`
              : `Partner application ${cleanRef} resubmitted (${input.name})`,
        }),
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });

      return { id: Number(existing.id), reference_code: cleanRef, status: 'pending' };
    });

    await invalidateDashboard();

    await emailService.queueEmailSafe({
      to: cleanEmail,
      ...emailTemplates.notification({
        title: `Partner Application Resubmitted — ${updated.reference_code}`,
        message: `Hi ${input.name}, your updated channel partner application (${updated.reference_code}) has been resubmitted and is back under review.`,
      }),
      metadata: { partnerRequestId: updated.id, referenceCode: updated.reference_code },
    });

    return sendSuccess(reply, updated, 'Partner application resubmitted for review');
  });
}
