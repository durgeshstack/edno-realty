import crypto from 'node:crypto';
import { HTTP_STATUS } from '@real-estate/shared';
import { withTransaction } from '../../core/database/index.js';
import { emailService, emailTemplates } from '../../core/email/index.js';
import {
  AppError,
  BadRequestError,
  ConflictError,
  NotFoundError,
} from '../../core/errors/index.js';
import { logger } from '../../core/logger/index.js';
import { getRedisClient } from '../../core/redis/index.js';
import {
  generateOpaqueToken,
  hashPassword,
  hashToken,
  verifyPassword,
} from '../../core/security/index.js';
import {
  ATTRIBUTION_LOCK_DAYS,
  CUSTOMER_SESSION_TTL_DAYS,
  ENQUIRY_MAX_PER_EMAIL_PER_DAY,
  OTP_EXPIRY_MINUTES,
  OTP_EXPIRY_SECONDS,
  OTP_MAX_ATTEMPTS,
  OTP_MAX_PER_EMAIL_PER_HOUR,
  OTP_MAX_PER_IP_PER_HOUR,
  OTP_PURPOSE_ENQUIRY,
  OTP_PURPOSE_SITE_VISIT,
  OTP_RESEND_COOLDOWN_SECONDS,
} from './customer-enquiry.constants.js';
import {
  createCustomerSession,
  findCityAdminUserIds,
  findCustomerByEmailOrMobile,
  findExistingLeadForProject,
  findOtpByToken,
  findPublishedProjectForEnquiry,
  generateNextCustomerCode,
  generateNextLeadCode,
  generateNextSiteVisitCode,
  incrementOtpAttempts,
  insertCustomerNotifications,
  insertOtpRecord,
  markOtpVerified,
  updateOtpForResend,
  validatePartnerReferral,
} from './customer-enquiry.repository.js';
import type {
  EnquirySendOtpInput,
  SiteVisitSendOtpInput,
} from './customer-enquiry.schema.js';
import type {
  CustomerEnquiryFlow,
  OtpFormMetadata,
  ResendOtpResponse,
  SendOtpResponse,
  VerifyEnquiryResponse,
  VerifySiteVisitResponse,
} from './customer-enquiry.types.js';

const memoryRateCounters = new Map<string, { count: number; expiresAtMs: number }>();

function generateSixDigitOtp(): string {
  return String(crypto.randomInt(100000, 999999));
}

function formatVisitDisplay(dateStr: string, timeStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  const dt = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, d ?? 1, hh ?? 10, mm ?? 0));
  const datePart = dt.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const hour24 = hh ?? 10;
  const period = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  const minuteStr = String(mm ?? 0).padStart(2, '0');
  return `${datePart} · ${hour12}:${minuteStr} ${period}`;
}

async function checkAndIncrementRateLimit(
  key: string,
  limit: number,
  windowSeconds: number,
  message: string,
): Promise<void> {
  try {
    const client = getRedisClient();
    const count = await client.incr(key);
    if (count === 1) {
      await client.expire(key, windowSeconds);
    }
    if (count > limit) {
      throw new AppError(message, {
        statusCode: HTTP_STATUS.TOO_MANY_REQUESTS,
        code: 'rate_limit_exceeded',
      });
    }
    return;
  } catch (err) {
    if (err instanceof AppError) throw err;
    logger.warn({ err, key }, 'Redis rate limit unavailable; using in-memory fallback');
  }

  const now = Date.now();
  const entry = memoryRateCounters.get(key);
  if (!entry || entry.expiresAtMs <= now) {
    memoryRateCounters.set(key, { count: 1, expiresAtMs: now + windowSeconds * 1000 });
    return;
  }
  entry.count += 1;
  if (entry.count > limit) {
    throw new AppError(message, {
      statusCode: HTTP_STATUS.TOO_MANY_REQUESTS,
      code: 'rate_limit_exceeded',
    });
  }
}

async function assertOtpSendRateLimits(email: string, ip: string): Promise<void> {
  await Promise.all([
    checkAndIncrementRateLimit(
      `cp03:otp:email:${email.toLowerCase()}`,
      OTP_MAX_PER_EMAIL_PER_HOUR,
      3600,
      'Too many OTP requests for this email. Please try again later.',
    ),
    checkAndIncrementRateLimit(
      `cp03:otp:ip:${ip}`,
      OTP_MAX_PER_IP_PER_HOUR,
      3600,
      'Too many OTP requests from this network. Please try again later.',
    ),
  ]);
}

async function sendOtpCore(params: {
  flow: CustomerEnquiryFlow;
  input: EnquirySendOtpInput | SiteVisitSendOtpInput;
  ip: string;
}): Promise<SendOtpResponse> {
  const { flow, input, ip } = params;

  // Anti-bot honeypot check (must be empty)
  if (input.honeypot && input.honeypot.trim().length > 0) {
    throw new BadRequestError('Unable to process request. Please try again.');
  }

  const project = await findPublishedProjectForEnquiry(input.project_id);
  if (!project) {
    throw new NotFoundError('Published project not found.');
  }

  await assertOtpSendRateLimits(input.email, ip);
  await checkAndIncrementRateLimit(
    `cp03:enquiry:email:${input.email.toLowerCase()}`,
    ENQUIRY_MAX_PER_EMAIL_PER_DAY,
    86400,
    'Daily enquiry limit reached for this email. Please try again tomorrow.',
  );

  const otp = generateSixDigitOtp();
  const otpHash = await hashPassword(otp);
  const otpToken = generateOpaqueToken(24);
  const expiresAt = new Date(Date.now() + OTP_EXPIRY_SECONDS * 1000);
  const nextResendAt = new Date(Date.now() + OTP_RESEND_COOLDOWN_SECONDS * 1000);
  const purpose = flow === 'site_visit_request' ? OTP_PURPOSE_SITE_VISIT : OTP_PURPOSE_ENQUIRY;

  const isSiteVisit = flow === 'site_visit_request' && 'preferred_date' in input;

  const metadata: OtpFormMetadata = {
    flow,
    name: input.name,
    mobile: input.mobile,
    email: input.email,
    notes: input.notes ? input.notes : null,
    project_id: project.id,
    project_name: project.name,
    city_id: project.city_id,
    preferred_date: isSiteVisit ? input.preferred_date : null,
    preferred_time: isSiteVisit ? input.preferred_time : null,
    visit_mode: isSiteVisit ? input.visit_mode : null,
    consent_given: true,
    consent_ip: ip,
    referral_code: input.referral_code ?? null,
  };

  await insertOtpRecord({
    token: otpToken,
    identifier: input.email,
    otpHash,
    purpose,
    expiresAt,
    metadata,
  });

  await emailService.queueEmailSafe({
    to: input.email,
    ...emailTemplates.customerVerificationOtp({
      name: input.name,
      code: otp,
      projectName: project.name,
      flowLabel: flow === 'site_visit_request' ? 'site visit request' : 'property enquiry',
      expiresMinutes: OTP_EXPIRY_MINUTES,
    }),
    metadata: { purpose, projectId: project.id, email: input.email },
  });

  return {
    otp_token: otpToken,
    message: `OTP sent to ${input.email}`,
    expires_in_seconds: OTP_EXPIRY_SECONDS,
    next_resend_at: nextResendAt.toISOString(),
  };
}

export async function sendEnquiryOtp(
  input: EnquirySendOtpInput,
  ip: string,
): Promise<SendOtpResponse> {
  return sendOtpCore({ flow: 'enquiry', input, ip });
}

export async function sendSiteVisitOtp(
  input: SiteVisitSendOtpInput,
  ip: string,
): Promise<SendOtpResponse> {
  return sendOtpCore({ flow: 'site_visit_request', input, ip });
}

async function resendOtpCore(params: {
  otpToken: string;
  purpose: string;
  ip: string;
}): Promise<ResendOtpResponse> {
  const record = await findOtpByToken(params.otpToken, params.purpose);
  if (!record || !record.metadata) {
    throw new NotFoundError('Verification session not found. Please submit the form again.');
  }
  if (record.verified_at) {
    throw new ConflictError('This verification session was already completed.', 'already_verified');
  }

  const lastSentMs = record.last_sent_at ? new Date(record.last_sent_at).getTime() : 0;
  const elapsedSec = (Date.now() - lastSentMs) / 1000;
  if (elapsedSec < OTP_RESEND_COOLDOWN_SECONDS) {
    const retryAfter = Math.ceil(OTP_RESEND_COOLDOWN_SECONDS - elapsedSec);
    throw new AppError(`Please wait ${retryAfter}s before requesting a new OTP.`, {
      statusCode: HTTP_STATUS.TOO_MANY_REQUESTS,
      code: 'resend_cooldown',
    });
  }

  await assertOtpSendRateLimits(record.identifier, params.ip);

  const otp = generateSixDigitOtp();
  const otpHash = await hashPassword(otp);
  const expiresAt = new Date(Date.now() + OTP_EXPIRY_SECONDS * 1000);
  const nextResendAt = new Date(Date.now() + OTP_RESEND_COOLDOWN_SECONDS * 1000);

  await updateOtpForResend({ id: record.id, otpHash, expiresAt });

  await emailService.queueEmailSafe({
    to: record.identifier,
    ...emailTemplates.customerVerificationOtp({
      name: record.metadata.name,
      code: otp,
      projectName: record.metadata.project_name,
      flowLabel:
        record.metadata.flow === 'site_visit_request' ? 'site visit request' : 'property enquiry',
      expiresMinutes: OTP_EXPIRY_MINUTES,
    }),
    metadata: { purpose: params.purpose, resend: true },
  });

  return {
    message: `OTP resent to ${record.identifier}`,
    expires_in_seconds: OTP_EXPIRY_SECONDS,
    next_resend_at: nextResendAt.toISOString(),
  };
}

export async function resendEnquiryOtp(otpToken: string, ip: string): Promise<ResendOtpResponse> {
  return resendOtpCore({ otpToken, purpose: OTP_PURPOSE_ENQUIRY, ip });
}

export async function resendSiteVisitOtp(otpToken: string, ip: string): Promise<ResendOtpResponse> {
  return resendOtpCore({ otpToken, purpose: OTP_PURPOSE_SITE_VISIT, ip });
}

async function verifyOtpCore(params: {
  otpToken: string;
  otp: string;
  purpose: string;
  ip: string;
  userAgent: string | null;
}): Promise<VerifyEnquiryResponse | VerifySiteVisitResponse> {
  const record = await findOtpByToken(params.otpToken, params.purpose);
  if (!record || !record.metadata) {
    throw new NotFoundError('Verification session not found. Please request a new OTP.');
  }
  if (record.verified_at) {
    const existingLeadCode = record.metadata.created_lead_code;
    throw new ConflictError(
      existingLeadCode
        ? `This OTP was already used for enquiry ${existingLeadCode}.`
        : 'This OTP was already used.',
      'already_verified',
    );
  }

  if (new Date(record.expires_at).getTime() < Date.now()) {
    throw new AppError('OTP has expired. Please request a new one.', {
      statusCode: 410,
      code: 'otp_expired',
    });
  }

  if (record.attempts >= OTP_MAX_ATTEMPTS) {
    throw new AppError('Too many incorrect attempts. Please request a new OTP.', {
      statusCode: HTTP_STATUS.TOO_MANY_REQUESTS,
      code: 'too_many_attempts',
    });
  }

  const valid = await verifyPassword(params.otp, record.otp_hash);
  if (!valid) {
    await incrementOtpAttempts(record.id);
    const remaining = Math.max(0, OTP_MAX_ATTEMPTS - (record.attempts + 1));
    if (remaining === 0) {
      throw new AppError('Too many incorrect attempts. Please request a new OTP.', {
        statusCode: HTTP_STATUS.TOO_MANY_REQUESTS,
        code: 'too_many_attempts',
      });
    }
    throw new BadRequestError(
      `Invalid OTP. ${remaining} ${remaining === 1 ? 'attempt' : 'attempts'} remaining.`,
    );
  }

  const meta = record.metadata;
  const rawSessionToken = generateOpaqueToken(32);
  const sessionTokenHash = hashToken(rawSessionToken);
  const sessionExpiresAt = new Date(Date.now() + CUSTOMER_SESSION_TTL_DAYS * 86_400_000);

  const txResult = await withTransaction(async (trx) => {
    // Re-check referral code validity inside transaction (active + approved + city-mapped)
    const partner = meta.referral_code
      ? await validatePartnerReferral(trx, meta.referral_code, meta.city_id)
      : null;

    const source = partner ? 'partner' : 'customer_portal';
    const attributionType: 'partner' | 'company' = partner ? 'partner' : 'company';
    const attributionLockedUntil = partner
      ? new Date(Date.now() + ATTRIBUTION_LOCK_DAYS * 86_400_000)
      : null;

    // Customer deduplication (email priority, then mobile)
    const existingCustomer = await findCustomerByEmailOrMobile(trx, meta.email, meta.mobile);
    let customerId: number;
    let customerCode: string;

    if (existingCustomer) {
      customerId = existingCustomer.id;
      customerCode = existingCustomer.customer_code;
      await trx('customers')
        .where({ id: customerId })
        .update({
          email_verified: true,
          ...(existingCustomer.email ? {} : { email: meta.email }),
          consent_given: true,
          consent_at: trx.fn.now(),
          consent_ip: meta.consent_ip,
          last_login_at: trx.fn.now(),
          last_login_ip: params.ip,
          updated_at: trx.fn.now(),
        });
    } else {
      customerCode = await generateNextCustomerCode(trx);
      const nameParts = meta.name.trim().split(/\s+/);
      const firstName = nameParts[0] ?? meta.name;
      const lastName = nameParts.slice(1).join(' ') || null;

      const [insertedCustomer] = await trx('customers')
        .insert({
          customer_code: customerCode,
          first_name: firstName,
          last_name: lastName,
          email: meta.email,
          mobile: meta.mobile,
          email_verified: true,
          mobile_verified: false,
          city_id: meta.city_id,
          source,
          source_partner_id: partner?.id ?? null,
          source_referral_code: partner?.referral_code ?? null,
          attribution_type: attributionType,
          attribution_locked_until: attributionLockedUntil,
          consent_given: true,
          consent_at: trx.fn.now(),
          consent_ip: meta.consent_ip,
          status: 'active',
          last_login_at: trx.fn.now(),
          last_login_ip: params.ip,
        })
        .returning<{ id: number | string }[]>('id');

      customerId = Number(insertedCustomer?.id);
    }

    // Duplicate lead check (same customer + same project)
    const existingLead = await findExistingLeadForProject(trx, customerId, meta.project_id);
    const duplicateStatus: 'none' | 'pending_review' = existingLead ? 'pending_review' : 'none';
    // Non-duplicate leads go straight into the city's Call Center Lead Pool (no auto-assign).
    const assignedTo: number | null = null;

    const leadCode = await generateNextLeadCode(trx);
    const [insertedLead] = await trx('leads')
      .insert({
        lead_code: leadCode,
        customer_id: customerId,
        project_id: meta.project_id,
        city_id: meta.city_id,
        source,
        source_partner_id: partner?.id ?? null,
        source_referral_code: partner?.referral_code ?? null,
        status: 'new',
        current_assigned_to: assignedTo,
        assignment_queue: 'call_center',
        duplicate_status: duplicateStatus,
        duplicate_of_lead_id: existingLead?.id ?? null,
        attribution_type: attributionType,
        attribution_locked_until: attributionLockedUntil,
        notes: meta.notes,
        created_by: null,
      })
      .returning<{ id: number | string }[]>('id');

    const leadId = Number(insertedLead?.id);

    await trx('lead_status_history').insert({
      lead_id: leadId,
      from_status: null,
      to_status: 'new',
      changed_by: null,
      notes:
        meta.flow === 'site_visit_request'
          ? 'Lead created from customer portal site visit request (email OTP verified)'
          : 'Lead created from customer portal enquiry (email OTP verified)',
    });

    let siteVisitCode: string | null = null;
    let siteVisitId: number | null = null;

    if (meta.flow === 'site_visit_request' && meta.preferred_date && meta.preferred_time) {
      siteVisitCode = await generateNextSiteVisitCode(trx);
      const [insertedVisit] = await trx('site_visits')
        .insert({
          site_visit_code: siteVisitCode,
          lead_id: leadId,
          project_id: meta.project_id,
          scheduled_date: meta.preferred_date,
          scheduled_time: meta.preferred_time,
          assigned_sales_executive: null,
          status: 'requested',
          requested_at: trx.fn.now(),
          customer_notes: meta.notes,
          visit_mode: meta.visit_mode ?? 'in_person',
          created_by: null,
        })
        .returning<{ id: number | string }[]>('id');

      siteVisitId = Number(insertedVisit?.id);

      await trx('site_visit_status_history').insert({
        site_visit_id: siteVisitId,
        from_status: null,
        to_status: 'requested',
        changed_by: null,
        notes: `Customer requested ${meta.visit_mode === 'live_video' ? 'live video tour' : 'in-person tour'}`,
      });
    }

    // Audit logs
    await trx('audit_logs').insert({
      user_type: 'customer',
      user_id: customerId,
      entity_type: 'lead',
      entity_id: leadId,
      action: 'create',
      old_value: null,
      new_value: JSON.stringify({
        lead_code: leadCode,
        source,
        project_id: meta.project_id,
        duplicate_status: duplicateStatus,
        summary: `Customer ${customerCode} submitted ${meta.flow} (${leadCode}) for ${meta.project_name}`,
      }),
      ip_address: params.ip,
      user_agent: params.userAgent,
    });

    if (duplicateStatus === 'pending_review') {
      await trx('audit_logs').insert({
        user_type: 'customer',
        user_id: customerId,
        entity_type: 'lead',
        entity_id: leadId,
        action: 'duplicate_flagged',
        old_value: null,
        new_value: JSON.stringify({
          lead_code: leadCode,
          duplicate_of_lead_id: existingLead?.id,
          summary: `Lead ${leadCode} flagged as potential duplicate of ${existingLead?.lead_code}`,
        }),
        ip_address: params.ip,
        user_agent: params.userAgent,
      });
    }

    if (siteVisitId && siteVisitCode) {
      await trx('audit_logs').insert({
        user_type: 'customer',
        user_id: customerId,
        entity_type: 'site_visit',
        entity_id: siteVisitId,
        action: 'create',
        old_value: null,
        new_value: JSON.stringify({
          site_visit_code: siteVisitCode,
          lead_code: leadCode,
          scheduled_date: meta.preferred_date,
          scheduled_time: meta.preferred_time,
          status: 'requested',
          summary: `Customer requested site visit ${siteVisitCode} for ${meta.project_name}`,
        }),
        ip_address: params.ip,
        user_agent: params.userAgent,
      });
    }

    // Internal notifications (new pool lead → city CCEs/CCM; duplicate → city admin; site visit → managers/admin)
    const adminIds = await findCityAdminUserIds(trx, meta.city_id);

    if (duplicateStatus === 'none') {
      const poolStaff = await trx('users')
        .where({ city_id: meta.city_id, status: 'active' })
        .whereIn('role_slug', ['call_center_executive', 'call_center_manager'])
        .whereNull('deleted_at')
        .pluck<{ id: number | string }[]>('id');
      let poolRecipients = Array.from(new Set(poolStaff.map((id) => Number(id))));
      if (poolRecipients.length === 0) {
        poolRecipients = adminIds;
      }
      if (poolRecipients.length === 0) {
        const superAdmins = await trx('users')
          .where({ role_slug: 'super_admin', status: 'active' })
          .whereNull('deleted_at')
          .pluck<{ id: number | string }[]>('id');
        poolRecipients = superAdmins.map((id) => Number(id));
      }
      if (poolRecipients.length > 0) {
        await insertCustomerNotifications(trx, {
          userIds: poolRecipients,
          type: 'lead_pool_new',
          title: `New lead in pool (${leadCode})`,
          message: `${meta.name} enquired about ${meta.project_name}. Pick it from the Lead Pool to start follow-up.`,
          referenceType: 'lead',
          referenceId: leadId,
          data: { lead_code: leadCode },
        });
      }
    }

    if (duplicateStatus === 'pending_review' || siteVisitId) {
      if (duplicateStatus === 'pending_review') {
        await insertCustomerNotifications(trx, {
          userIds: adminIds,
          type: 'lead_duplicate_flagged',
          title: `Duplicate enquiry flagged (${leadCode})`,
          message: `${meta.name} submitted another enquiry for ${meta.project_name} (existing: ${existingLead?.lead_code}).`,
          referenceType: 'lead',
          referenceId: leadId,
          data: { lead_code: leadCode, duplicate_of_lead_code: existingLead?.lead_code },
        });
      }
      if (siteVisitId && siteVisitCode) {
        const cityManagers = await trx('users')
          .where({ city_id: meta.city_id, status: 'active' })
          .whereIn('role_slug', ['call_center_manager', 'sales_manager'])
          .whereNull('deleted_at')
          .pluck<{ id: number | string }[]>('id');
        let recipients = Array.from(
          new Set([
            ...adminIds,
            ...cityManagers.map((id) => Number(id)),
          ]),
        );
        // Fallback to Super Admin if the city has no active CRM staff yet
        if (recipients.length === 0) {
          const superAdmins = await trx('users')
            .where({ role_slug: 'super_admin', status: 'active' })
            .whereNull('deleted_at')
            .pluck<{ id: number | string }[]>('id');
          recipients = superAdmins.map((id) => Number(id));
        }
        await insertCustomerNotifications(trx, {
          userIds: recipients,
          type: 'site_visit_requested',
          title: `New site visit request (${siteVisitCode})`,
          message: `${meta.name} requested a site visit for ${meta.project_name} on ${meta.preferred_date} at ${meta.preferred_time}.`,
          referenceType: 'site_visit',
          referenceId: siteVisitId,
          data: { site_visit_code: siteVisitCode, lead_code: leadCode },
        });
      }
    }

    // Create auto-login customer session
    await createCustomerSession(trx, {
      customerId,
      tokenHash: sessionTokenHash,
      ipAddress: params.ip,
      userAgent: params.userAgent,
      expiresAt: sessionExpiresAt,
    });

    await markOtpVerified(trx, {
      id: record.id,
      customerId,
      metadata: { ...meta, created_lead_code: leadCode },
    });

    return {
      customerId,
      customerCode,
      leadCode,
      duplicateStatus,
      siteVisitCode,
      attributionType,
      partnerName: partner?.name,
    };
  });

  // Queue customer confirmation email asynchronously
  await emailService.queueEmailSafe({
    to: meta.email,
    ...emailTemplates.notification({
      title: txResult.siteVisitCode
        ? `Site Visit Request Received — ${txResult.siteVisitCode}`
        : `Enquiry Received — ${txResult.leadCode}`,
      message: txResult.siteVisitCode
        ? `Hi ${meta.name}, your site visit request (${txResult.siteVisitCode}, Lead Ref: ${txResult.leadCode}) for ${meta.project_name} has been received. Preferred slot: ${formatVisitDisplay(meta.preferred_date!, meta.preferred_time!)}. Our team will confirm shortly.`
        : `Hi ${meta.name}, thank you for your enquiry (${txResult.leadCode}) for ${meta.project_name}. Our sales team will reach out to you on ${meta.mobile} within 24 hours.`,
    }),
    metadata: { leadCode: txResult.leadCode, siteVisitCode: txResult.siteVisitCode },
  });

  const baseResponse: VerifyEnquiryResponse = {
    lead_code: txResult.leadCode,
    reference: txResult.leadCode,
    status: txResult.siteVisitCode ? 'requested' : 'new',
    customer: {
      id: txResult.customerId,
      customer_code: txResult.customerCode,
      name: meta.name,
      email: meta.email,
    },
    project: {
      id: meta.project_id,
      name: meta.project_name,
    },
    duplicate_status: txResult.duplicateStatus,
    ...(txResult.duplicateStatus === 'pending_review'
      ? {
          duplicate_message:
            'This enquiry is being reviewed alongside an earlier enquiry. Our team will contact you shortly.',
        }
      : {}),
    attribution: {
      type: txResult.attributionType,
      ...(txResult.partnerName ? { partner_name: txResult.partnerName } : {}),
    },
    auto_logged_in: true,
    customer_session_token: rawSessionToken,
    message:
      txResult.duplicateStatus === 'pending_review'
        ? 'Enquiry submitted for review.'
        : 'Enquiry submitted! Our team will contact you within 24 hours.',
    next_steps: `Our sales team will call you on ${meta.mobile} within 24 hours.`,
    view_link: '/account/enquiries',
  };

  if (txResult.siteVisitCode && meta.preferred_date && meta.preferred_time) {
    const visitResponse: VerifySiteVisitResponse = {
      ...baseResponse,
      site_visit_code: txResult.siteVisitCode,
      preferred_visit: {
        date: meta.preferred_date,
        time: meta.preferred_time,
        formatted: formatVisitDisplay(meta.preferred_date, meta.preferred_time),
        mode: meta.visit_mode ?? 'in_person',
      },
      message: 'Site visit request received! Our team will confirm shortly.',
      next_steps: `Our team will call you on ${meta.mobile} to confirm the site visit.`,
    };
    return visitResponse;
  }

  return baseResponse;
}

export async function verifyEnquiryOtp(
  otpToken: string,
  otp: string,
  ip: string,
  userAgent: string | null,
): Promise<VerifyEnquiryResponse> {
  return verifyOtpCore({
    otpToken,
    otp,
    purpose: OTP_PURPOSE_ENQUIRY,
    ip,
    userAgent,
  });
}

export async function verifySiteVisitOtp(
  otpToken: string,
  otp: string,
  ip: string,
  userAgent: string | null,
): Promise<VerifySiteVisitResponse> {
  return (await verifyOtpCore({
    otpToken,
    otp,
    purpose: OTP_PURPOSE_SITE_VISIT,
    ip,
    userAgent,
  })) as VerifySiteVisitResponse;
}
