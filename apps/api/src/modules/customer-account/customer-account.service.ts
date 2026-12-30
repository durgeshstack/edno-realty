import crypto from 'node:crypto';
import { formatFullName, HTTP_STATUS } from '@real-estate/shared';
import { db, withTransaction } from '../../core/database/index.js';
import { emailService, emailTemplates } from '../../core/email/index.js';
import {
  AppError,
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from '../../core/errors/index.js';
import { logger } from '../../core/logger/index.js';
import { getRedisClient } from '../../core/redis/index.js';
import {
  generateOpaqueToken,
  hashPassword,
  hashToken,
  verifyPassword,
} from '../../core/security/index.js';
import { slugifyProjectName } from '../customer-projects/customer-projects.service.js';
import {
  CUSTOMER_ACCESS_EXPIRES_IN,
  CUSTOMER_SESSION_TTL_DAYS,
  detectDeviceType,
  mapLeadStatusForCustomer,
  mapSiteVisitStatusForCustomer,
  OTP_EXPIRY_MINUTES,
  OTP_EXPIRY_SECONDS,
  OTP_MAX_ATTEMPTS,
  OTP_MAX_PER_EMAIL_PER_HOUR,
  OTP_MAX_PER_IP_PER_HOUR,
  OTP_PURPOSE_EMAIL_CHANGE,
  OTP_PURPOSE_LOGIN,
  OTP_RESEND_COOLDOWN_SECONDS,
} from './customer-account.constants.js';
import {
  enforceMaxSessionsAndCreate,
  findCustomerByEmail,
  findCustomerProfileById,
  findCustomerSessions,
  findEnquiryOwnershipAndDetail,
  findSiteVisitOwnershipAndDetail,
  listCustomerEnquiries,
  listCustomerSiteVisits,
  revokeAllCustomerSessions,
  revokeSessionById,
} from './customer-account.repository.js';
import type {
  ListEnquiriesQuery,
  ListSiteVisitsQuery,
  UpdateCustomerProfileInput,
} from './customer-account.schema.js';
import type {
  AuthenticatedCustomer,
  CustomerEnquiryDetail,
  CustomerProfileResponse,
  CustomerSessionItem,
  CustomerSiteVisitDetail,
} from './customer-account.types.js';

const memoryRateMap = new Map<string, { count: number; expiresAtMs: number }>();

function generateSixDigitOtp(): string {
  return String(crypto.randomInt(100000, 999999));
}

function toIso(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (val instanceof Date) return val.toISOString();
  return String(val);
}

function toDateOnly(val: unknown): string {
  if (!val) return '';
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  return String(val).slice(0, 10);
}

function formatDateTimeLabel(dateStr: string, timeStr: string | null): string {
  if (!dateStr) return '—';
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, d ?? 1));
  const datePart = dt.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
  if (!timeStr) return datePart;
  const parts = timeStr.split(':');
  const hour24 = Number(parts[0] ?? 0);
  const minute = String(parts[1] ?? '00').padStart(2, '0');
  const period = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${datePart} · ${hour12}:${minute} ${period}`;
}

async function checkRateLimit(key: string, limit: number, windowSeconds: number): Promise<void> {
  try {
    const client = getRedisClient();
    const count = await client.incr(key);
    if (count === 1) await client.expire(key, windowSeconds);
    if (count > limit) {
      throw new AppError('Too many requests. Please try again later.', {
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
  const entry = memoryRateMap.get(key);
  if (!entry || entry.expiresAtMs <= now) {
    memoryRateMap.set(key, { count: 1, expiresAtMs: now + windowSeconds * 1000 });
    return;
  }
  entry.count += 1;
  if (entry.count > limit) {
    throw new AppError('Too many requests. Please try again later.', {
      statusCode: HTTP_STATUS.TOO_MANY_REQUESTS,
      code: 'rate_limit_exceeded',
    });
  }
}

export async function sendLoginOtp(email: string, ip: string) {
  await Promise.all([
    checkRateLimit(`cp04:login:email:${email.toLowerCase()}`, OTP_MAX_PER_EMAIL_PER_HOUR, 3600),
    checkRateLimit(`cp04:login:ip:${ip}`, OTP_MAX_PER_IP_PER_HOUR, 3600),
  ]);

  const customer = await findCustomerByEmail(email);
  const otpToken = generateOpaqueToken(24);
  const otp = generateSixDigitOtp();
  const otpHash = await hashPassword(otp);
  const expiresAt = new Date(Date.now() + OTP_EXPIRY_SECONDS * 1000);
  const nextResendAt = new Date(Date.now() + OTP_RESEND_COOLDOWN_SECONDS * 1000);

  // Store OTP row even if unregistered (marked unregistered in metadata) to preserve anti-enumeration.
  await db('otp_verifications').insert({
    entity_type: 'customer',
    entity_id: customer ? Number(customer.id) : null,
    identifier: email.toLowerCase(),
    otp_hash: otpHash,
    purpose: OTP_PURPOSE_LOGIN,
    attempts: 0,
    expires_at: expiresAt,
    last_sent_at: db.fn.now(),
    token: otpToken,
    metadata: JSON.stringify({ registered: Boolean(customer) }),
  });

  const emailClean = email.trim().toLowerCase();
  const displayName = customer
    ? formatFullName(
        customer.first_name ? String(customer.first_name) : null,
        customer.last_name ? String(customer.last_name) : null,
      ) || 'there'
    : 'there';

  await emailService.queueEmailSafe({
    to: emailClean,
    subject: 'Your Edno Realty Verification Code',
    text: `Hi ${displayName},\n\nYour 6-digit verification code to sign in to Edno Realty is: ${otp}\n\nThis code expires in ${OTP_EXPIRY_MINUTES} minutes. If you did not request this code, you can safely ignore this email.`,
    html: `<div style="font-family:Arial,sans-serif;color:#0F2C4C;line-height:1.6;"><h2 style="margin:0 0 12px;">Your Verification Code</h2><p>Hi ${displayName},</p><p>Use the 6-digit code below to sign in or create your Edno Realty account:</p><p style="font-size:28px;font-weight:700;letter-spacing:6px;margin:20px 0;color:#0F2C4C;">${otp}</p><p style="font-size:13px;color:#4A5B6E;">This code expires in ${OTP_EXPIRY_MINUTES} minutes. If you did not request this, you can safely ignore this email.</p></div>`,
    metadata: { purpose: OTP_PURPOSE_LOGIN, customerId: customer ? Number(customer.id) : null },
  });

  return {
    otp_token: otpToken,
    message: "We've sent a 6-digit verification code to your email.",
    expires_in_seconds: OTP_EXPIRY_SECONDS,
    next_resend_at: nextResendAt.toISOString(),
  };
}

export async function resendLoginOtp(otpToken: string, ip: string) {
  const row = await db('otp_verifications')
    .where({ token: otpToken, purpose: OTP_PURPOSE_LOGIN })
    .first();

  if (!row) {
    throw new NotFoundError('Login session not found. Please request a new code.');
  }
  if (row.verified_at) {
    throw new ConflictError('This login code was already used.', 'already_verified');
  }

  const lastSentMs = row.last_sent_at ? new Date(row.last_sent_at as string | Date).getTime() : 0;
  const elapsedSec = (Date.now() - lastSentMs) / 1000;
  if (elapsedSec < OTP_RESEND_COOLDOWN_SECONDS) {
    const retryAfter = Math.ceil(OTP_RESEND_COOLDOWN_SECONDS - elapsedSec);
    throw new AppError(`Please wait ${retryAfter}s before requesting a new code.`, {
      statusCode: HTTP_STATUS.TOO_MANY_REQUESTS,
      code: 'resend_cooldown',
    });
  }

  const email = String(row.identifier);
  await Promise.all([
    checkRateLimit(`cp04:login:email:${email.toLowerCase()}`, OTP_MAX_PER_EMAIL_PER_HOUR, 3600),
    checkRateLimit(`cp04:login:ip:${ip}`, OTP_MAX_PER_IP_PER_HOUR, 3600),
  ]);

  const otp = generateSixDigitOtp();
  const otpHash = await hashPassword(otp);
  const expiresAt = new Date(Date.now() + OTP_EXPIRY_SECONDS * 1000);
  const nextResendAt = new Date(Date.now() + OTP_RESEND_COOLDOWN_SECONDS * 1000);

  await db('otp_verifications')
    .where({ id: row.id })
    .update({
      otp_hash: otpHash,
      attempts: 0,
      expires_at: expiresAt,
      last_sent_at: db.fn.now(),
    });

  const customer = await findCustomerByEmail(email);
  const displayName = customer
    ? formatFullName(
        customer.first_name ? String(customer.first_name) : null,
        customer.last_name ? String(customer.last_name) : null,
      ) || 'there'
    : 'there';

  await emailService.queueEmailSafe({
    to: email,
    subject: 'Your Edno Realty Verification Code',
    text: `Hi ${displayName},\n\nYour new 6-digit verification code to sign in to Edno Realty is: ${otp}\n\nThis code expires in ${OTP_EXPIRY_MINUTES} minutes.`,
    html: `<div style="font-family:Arial,sans-serif;color:#0F2C4C;line-height:1.6;"><h2 style="margin:0 0 12px;">Your Verification Code</h2><p>Hi ${displayName},</p><p>Use the 6-digit code below to sign in or create your Edno Realty account:</p><p style="font-size:28px;font-weight:700;letter-spacing:6px;margin:20px 0;color:#0F2C4C;">${otp}</p><p style="font-size:13px;color:#4A5B6E;">This code expires in ${OTP_EXPIRY_MINUTES} minutes.</p></div>`,
    metadata: { purpose: OTP_PURPOSE_LOGIN, resend: true },
  });

  return {
    message: "We've sent a new 6-digit verification code to your email.",
    expires_in_seconds: OTP_EXPIRY_SECONDS,
    next_resend_at: nextResendAt.toISOString(),
  };
}

export async function verifyLoginOtp(
  otpToken: string,
  otp: string,
  ip: string,
  userAgent: string | null,
) {
  const row = await db('otp_verifications')
    .where({ token: otpToken, purpose: OTP_PURPOSE_LOGIN })
    .first();

  if (!row) {
    throw new BadRequestError('Invalid login code. Please try again.');
  }
  if (row.verified_at) {
    throw new ConflictError('This login code was already used.', 'already_verified');
  }
  if (new Date(row.expires_at as string | Date).getTime() < Date.now()) {
    throw new AppError('OTP has expired. Please request a new one.', {
      statusCode: 410,
      code: 'otp_expired',
    });
  }
  if (Number(row.attempts) >= OTP_MAX_ATTEMPTS) {
    throw new AppError('Too many incorrect attempts. Please request a new OTP.', {
      statusCode: HTTP_STATUS.TOO_MANY_REQUESTS,
      code: 'too_many_attempts',
    });
  }

  const matched = await verifyPassword(otp, String(row.otp_hash));
  if (!matched) {
    await db('otp_verifications').where({ id: row.id }).increment('attempts', 1);
    const remaining = Math.max(0, OTP_MAX_ATTEMPTS - (Number(row.attempts) + 1));
    if (remaining === 0) {
      throw new AppError('Too many incorrect attempts. Please request a new OTP.', {
        statusCode: HTTP_STATUS.TOO_MANY_REQUESTS,
        code: 'too_many_attempts',
      });
    }
    throw new BadRequestError(`Invalid OTP. ${remaining} attempt(s) remaining.`);
  }

  const existingCustomer = await findCustomerByEmail(String(row.identifier));
  const isNewCustomer = !existingCustomer;
  const emailClean = String(row.identifier).trim().toLowerCase();

  const rawToken = generateOpaqueToken(32);
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + CUSTOMER_SESSION_TTL_DAYS * 86_400_000);

  const resolvedCustomer = await withTransaction(async (trx) => {
    await trx('otp_verifications').where({ id: row.id }).update({ verified_at: trx.fn.now() });

    let activeCustomer: Record<string, unknown>;
    if (!existingCustomer) {
      const maxCus = await trx('customers').max('id as max_id').first();
      const nextNum = Number(maxCus?.max_id ?? 0) + 1;
      const customerCode = `CUS${String(nextNum).padStart(4, '0')}`;
      const rawPrefix = emailClean.split('@')[0]?.replace(/[._-]+/g, ' ').trim() || 'Customer';
      const firstName = rawPrefix
        .split(/\s+/)
        .map((w) => (w ? w[0]!.toUpperCase() + w.slice(1) : ''))
        .join(' ')
        .slice(0, 80);

      const [inserted] = await trx('customers')
        .insert({
          customer_code: customerCode,
          first_name: firstName || 'Customer',
          last_name: null,
          email: emailClean,
          mobile: null,
          email_verified: true,
          mobile_verified: false,
          source: 'portal',
          attribution_type: 'company',
          consent_given: true,
          consent_at: trx.fn.now(),
          consent_ip: ip,
          status: 'active',
          last_login_at: trx.fn.now(),
          last_login_ip: ip,
        })
        .returning('*');

      activeCustomer = inserted as Record<string, unknown>;
      const newCustomerId = Number(activeCustomer.id);

      await trx('audit_logs').insert({
        user_type: 'customer',
        user_id: newCustomerId,
        entity_type: 'customer',
        entity_id: newCustomerId,
        action: 'create',
        old_value: null,
        new_value: JSON.stringify({
          customer_code: customerCode,
          email: emailClean,
          summary: `Customer ${customerCode} auto-registered via Email OTP sign-in`,
        }),
        ip_address: ip,
        user_agent: userAgent,
      });
    } else {
      activeCustomer = existingCustomer;
      const existingCustomerId = Number(activeCustomer.id);
      await trx('customers')
        .where({ id: existingCustomerId })
        .update({
          email_verified: true,
          last_login_at: trx.fn.now(),
          last_login_ip: ip,
          updated_at: trx.fn.now(),
        });
    }

    const activeCustomerId = Number(activeCustomer.id);
    await enforceMaxSessionsAndCreate(trx, {
      customerId: activeCustomerId,
      tokenHash,
      ipAddress: ip,
      userAgent,
      expiresAt,
    });

    await trx('audit_logs').insert({
      user_type: 'customer',
      user_id: activeCustomerId,
      entity_type: 'customer',
      entity_id: activeCustomerId,
      action: 'login',
      old_value: null,
      new_value: JSON.stringify({
        summary: `Customer ${String(activeCustomer.customer_code)} ${isNewCustomer ? 'registered & signed in' : 'signed in'} via OTP`,
      }),
      ip_address: ip,
      user_agent: userAgent,
    });

    return activeCustomer;
  });

  const customerId = Number(resolvedCustomer.id);
  const name =
    formatFullName(
      resolvedCustomer.first_name ? String(resolvedCustomer.first_name) : null,
      resolvedCustomer.last_name ? String(resolvedCustomer.last_name) : null,
    ) || String(resolvedCustomer.email);

  return {
    customer: {
      id: customerId,
      customer_code: String(resolvedCustomer.customer_code),
      name,
      email: String(resolvedCustomer.email),
      mobile: resolvedCustomer.mobile ? String(resolvedCustomer.mobile) : null,
    },
    token: rawToken,
    expires_in: CUSTOMER_ACCESS_EXPIRES_IN,
    message: 'Login successful',
  };
}

export async function logoutCurrentSession(
  customer: AuthenticatedCustomer,
  ip: string,
  userAgent: string | null,
) {
  await revokeSessionById(customer.id, customer.sessionId);
  await db('audit_logs').insert({
    user_type: 'customer',
    user_id: customer.id,
    entity_type: 'customer',
    entity_id: customer.id,
    action: 'logout',
    old_value: null,
    new_value: JSON.stringify({ session_id: customer.sessionId }),
    ip_address: ip,
    user_agent: userAgent,
  });
  return { message: 'Logged out successfully.' };
}

export async function logoutAllSessions(
  customer: AuthenticatedCustomer,
  ip: string,
  userAgent: string | null,
) {
  const revoked = await revokeAllCustomerSessions(customer.id);
  await db('audit_logs').insert({
    user_type: 'customer',
    user_id: customer.id,
    entity_type: 'customer',
    entity_id: customer.id,
    action: 'logout_all',
    old_value: null,
    new_value: JSON.stringify({ sessions_revoked: revoked }),
    ip_address: ip,
    user_agent: userAgent,
  });
  return { sessions_revoked: revoked, message: 'All sessions logged out.' };
}

export async function getCustomerMe(customer: AuthenticatedCustomer) {
  const [profile, sessions] = await Promise.all([
    findCustomerProfileById(customer.id),
    findCustomerSessions(customer.id),
  ]);
  if (!profile) {
    throw new UnauthorizedError('Account not found.');
  }
  const currentSession = sessions.find((s) => Number(s.id) === customer.sessionId) ?? null;

  return {
    customer: {
      id: Number(profile.id),
      customer_code: String(profile.customer_code),
      name:
        formatFullName(
          profile.first_name ? String(profile.first_name) : null,
          profile.last_name ? String(profile.last_name) : null,
        ) || String(profile.email),
      email: String(profile.email),
      mobile: profile.mobile ? String(profile.mobile) : null,
      email_verified: Boolean(profile.email_verified),
      mobile_verified: Boolean(profile.mobile_verified),
      created_at: toIso(profile.created_at),
    },
    session: currentSession
      ? {
          id: Number(currentSession.id),
          ip_address: currentSession.ip_address ? String(currentSession.ip_address) : null,
          device_type: detectDeviceType(
            currentSession.user_agent ? String(currentSession.user_agent) : null,
          ),
          created_at: toIso(currentSession.created_at),
          expires_at: toIso(currentSession.expires_at),
        }
      : null,
  };
}

export async function listCustomerSessions(
  customer: AuthenticatedCustomer,
): Promise<{ sessions: CustomerSessionItem[]; total: number }> {
  const rows = await findCustomerSessions(customer.id);
  const sessions: CustomerSessionItem[] = rows.map((r) => {
    const id = Number(r.id);
    const isCurrent = id === customer.sessionId;
    const ua = r.user_agent ? String(r.user_agent) : null;
    return {
      id,
      ip_address: r.ip_address ? String(r.ip_address) : null,
      user_agent: ua,
      device_type: detectDeviceType(ua),
      created_at: toIso(r.created_at),
      expires_at: toIso(r.expires_at),
      is_current: isCurrent,
      actions_available: {
        can_logout: !isCurrent,
      },
    };
  });
  return { sessions, total: sessions.length };
}

export async function revokeSpecificCustomerSession(
  customer: AuthenticatedCustomer,
  targetSessionId: number,
) {
  if (targetSessionId === customer.sessionId) {
    throw new BadRequestError('Use Logout to end your current session.');
  }
  const ok = await revokeSessionById(customer.id, targetSessionId);
  if (!ok) {
    throw new NotFoundError('Active session not found.');
  }
  return { message: 'Session logged out.' };
}

export async function getCustomerEnquiries(
  customer: AuthenticatedCustomer,
  query: ListEnquiriesQuery,
) {
  const result = await listCustomerEnquiries(customer.id, query);
  const totalPages = Math.max(1, Math.ceil(result.total / query.limit));

  return {
    data: result.rows.map((r) => {
      const mapped = mapLeadStatusForCustomer(String(r.status));
      return {
        id: Number(r.id),
        lead_code: String(r.lead_code),
        status: String(r.status),
        status_display: mapped.label,
        status_tone: mapped.tone,
        project: {
          id: Number(r.project_id),
          name: String(r.project_name),
          location: r.project_location ? String(r.project_location) : null,
        },
        site_visits_count: Number(r.site_visits_count ?? 0),
        booking_code: r.booking_code ? String(r.booking_code) : null,
        created_at: toIso(r.created_at),
        updated_at: toIso(r.updated_at),
      };
    }),
    pagination: {
      current_page: query.page,
      per_page: query.limit,
      total: result.total,
      total_pages: totalPages,
    },
  };
}

export async function getCustomerEnquiryDetail(
  customer: AuthenticatedCustomer,
  leadId: number,
): Promise<CustomerEnquiryDetail> {
  const found = await findEnquiryOwnershipAndDetail(leadId);
  if (!found) {
    throw new NotFoundError('Enquiry not found.');
  }
  if (Number(found.lead.customer_id) !== customer.id) {
    throw new ForbiddenError('You do not have permission to view this enquiry.');
  }

  const l = found.lead;
  const mapped = mapLeadStatusForCustomer(String(l.status));
  const projectName = String(l.project_name);
  const projectId = Number(l.project_id);

  const timeline = found.history.map((h) => {
    const hStatus = mapLeadStatusForCustomer(String(h.to_status));
    return {
      date: toIso(h.created_at),
      status: hStatus.label,
      actor: h.changed_by === null ? 'You' : 'Our team',
    };
  });

  if (timeline.length === 0) {
    timeline.push({
      date: toIso(l.created_at),
      status: mapped.label,
      actor: 'You',
    });
  }

  return {
    id: Number(l.id),
    lead_code: String(l.lead_code),
    status: String(l.status),
    status_display: mapped.label,
    status_tone: mapped.tone,
    project: {
      id: projectId,
      project_code: String(l.project_code),
      name: projectName,
      location: l.project_location ? String(l.project_location) : null,
      city: {
        id: Number(l.city_id),
        name: String(l.city_name),
        state_code: String(l.state_code ?? 'IN'),
      },
      project_type: String(l.project_type),
      builder: {
        id: Number(l.builder_id),
        name: String(l.builder_name),
      },
      view_link: `/projects/${projectId}/${slugifyProjectName(projectName)}`,
    },
    notes: l.notes ? String(l.notes) : null,
    timeline,
    site_visits: found.siteVisits.map((sv) => {
      const svMap = mapSiteVisitStatusForCustomer(String(sv.status));
      return {
        id: Number(sv.id),
        site_visit_code: String(sv.site_visit_code),
        scheduled_date: toDateOnly(sv.scheduled_date),
        scheduled_time: sv.scheduled_time ? String(sv.scheduled_time).slice(0, 5) : null,
        status: String(sv.status),
        status_display: svMap.label,
        status_tone: svMap.tone,
      };
    }),
    booking: found.booking
      ? {
          booking_code: String(found.booking.booking_code),
          booking_date: toDateOnly(found.booking.booking_date),
          status: String(found.booking.status),
          status_display:
            String(found.booking.status).toLowerCase() === 'confirmed'
              ? 'Confirmed'
              : 'In Progress',
        }
      : null,
    created_at: toIso(l.created_at),
    updated_at: toIso(l.updated_at),
    actions_available: {
      can_edit: false,
      can_delete: false,
      can_view_project: true,
      can_view_site_visits: true,
    },
  };
}

export async function getCustomerSiteVisits(
  customer: AuthenticatedCustomer,
  query: ListSiteVisitsQuery,
) {
  const result = await listCustomerSiteVisits(customer.id, query);
  const totalPages = Math.max(1, Math.ceil(result.total / query.limit));

  return {
    data: result.rows.map((r) => {
      const mapped = mapSiteVisitStatusForCustomer(String(r.status));
      return {
        id: Number(r.id),
        site_visit_code: String(r.site_visit_code),
        project: {
          id: Number(r.project_id),
          name: String(r.project_name),
        },
        lead: {
          id: Number(r.lead_id),
          lead_code: String(r.lead_code),
        },
        scheduled_date: toDateOnly(r.scheduled_date),
        scheduled_time: r.scheduled_time ? String(r.scheduled_time).slice(0, 5) : null,
        status: String(r.status),
        status_display: mapped.label,
        status_tone: mapped.tone,
        requested_at: r.requested_at ? toIso(r.requested_at) : null,
        created_at: toIso(r.created_at),
      };
    }),
    pagination: {
      current_page: query.page,
      per_page: query.limit,
      total: result.total,
      total_pages: totalPages,
    },
  };
}

export async function getCustomerSiteVisitDetail(
  customer: AuthenticatedCustomer,
  siteVisitId: number,
): Promise<CustomerSiteVisitDetail> {
  const found = await findSiteVisitOwnershipAndDetail(siteVisitId);
  if (!found) {
    throw new NotFoundError('Site visit not found.');
  }
  if (Number(found.visit.customer_id) !== customer.id) {
    throw new ForbiddenError('You do not have permission to view this site visit.');
  }

  const sv = found.visit;
  const mapped = mapSiteVisitStatusForCustomer(String(sv.status));
  const scheduledDate = toDateOnly(sv.scheduled_date);
  const scheduledTime = sv.scheduled_time ? String(sv.scheduled_time).slice(0, 5) : null;
  const projectName = String(sv.project_name);
  const projectId = Number(sv.project_id);

  const confirmedEntry = found.history.find((h) => String(h.to_status) === 'scheduled');
  const completedEntry = found.history.find((h) => String(h.to_status) === 'completed');

  // Privacy rule BR-16: first name only, otherwise "Our team"
  const execFirstName = sv.executive_first_name ? String(sv.executive_first_name).trim() : '';

  return {
    id: Number(sv.id),
    site_visit_code: String(sv.site_visit_code),
    status: String(sv.status),
    status_display: mapped.label,
    status_tone: mapped.tone,
    project: {
      id: projectId,
      project_code: String(sv.project_code),
      name: projectName,
      location: sv.project_location ? String(sv.project_location) : null,
      latitude: sv.latitude !== null && sv.latitude !== undefined ? Number(sv.latitude) : null,
      longitude: sv.longitude !== null && sv.longitude !== undefined ? Number(sv.longitude) : null,
      view_link: `/projects/${projectId}/${slugifyProjectName(projectName)}`,
    },
    lead: {
      id: Number(sv.lead_id),
      lead_code: String(sv.lead_code),
      view_link: `/account/enquiries/${Number(sv.lead_id)}`,
    },
    visit: {
      scheduled_date: scheduledDate,
      scheduled_time: scheduledTime,
      formatted: formatDateTimeLabel(scheduledDate, scheduledTime),
      requested_at: sv.requested_at ? toIso(sv.requested_at) : null,
      confirmed_at: confirmedEntry ? toIso(confirmedEntry.created_at) : null,
      completed_at: completedEntry ? toIso(completedEntry.created_at) : null,
    },
    customer_notes: sv.customer_notes ? String(sv.customer_notes) : null,
    feedback: sv.feedback ? String(sv.feedback) : null,
    team: {
      assigned: Boolean(sv.assigned_sales_executive),
      executive_display: execFirstName || 'Our team',
    },
    actions_available: {
      can_cancel: false,
      can_reschedule: false,
      can_view_lead: true,
      can_view_project: true,
    },
  };
}

export async function getCustomerProfile(
  customer: AuthenticatedCustomer,
): Promise<CustomerProfileResponse> {
  const row = await findCustomerProfileById(customer.id);
  if (!row) {
    throw new NotFoundError('Customer profile not found.');
  }

  return {
    id: Number(row.id),
    customer_code: String(row.customer_code),
    name:
      formatFullName(
        row.first_name ? String(row.first_name) : null,
        row.last_name ? String(row.last_name) : null,
      ) || String(row.email),
    email: String(row.email),
    mobile: row.mobile ? String(row.mobile) : null,
    email_verified: Boolean(row.email_verified),
    mobile_verified: Boolean(row.mobile_verified),
    city: row.city_id
      ? { id: Number(row.city_id), name: String(row.city_name ?? '') }
      : null,
    created_at: toIso(row.created_at),
    actions_available: {
      can_edit_name: true,
      can_edit_mobile: true,
      can_change_email: true,
      can_delete_account: false,
    },
  };
}

export async function updateCustomerProfile(
  customer: AuthenticatedCustomer,
  input: UpdateCustomerProfileInput,
  ip: string,
  userAgent: string | null,
) {
  const existing = await findCustomerProfileById(customer.id);
  if (!existing) {
    throw new NotFoundError('Customer profile not found.');
  }

  const updates: Record<string, unknown> = { updated_at: db.fn.now() };
  let mobileChanged = false;

  if (input.name !== undefined) {
    const parts = input.name.trim().split(/\s+/);
    updates.first_name = parts[0] ?? input.name;
    updates.last_name = parts.slice(1).join(' ') || null;
  }

  if (input.mobile !== undefined && input.mobile !== String(existing.mobile ?? '')) {
    const conflict = await db('customers')
      .where('mobile', input.mobile)
      .whereNot('id', customer.id)
      .whereNull('deleted_at')
      .first();
    if (conflict) {
      throw new ConflictError('This mobile number is already registered with another account.');
    }
    updates.mobile = input.mobile;
    updates.mobile_verified = false;
    mobileChanged = true;
  }

  const [updated] = await db('customers')
    .where({ id: customer.id })
    .update(updates)
    .returning(['id', 'first_name', 'last_name', 'mobile', 'mobile_verified', 'updated_at']);

  await db('audit_logs').insert({
    user_type: 'customer',
    user_id: customer.id,
    entity_type: 'customer',
    entity_id: customer.id,
    action: 'update',
    old_value: JSON.stringify({
      name: formatFullName(
        existing.first_name ? String(existing.first_name) : null,
        existing.last_name ? String(existing.last_name) : null,
      ),
      mobile: existing.mobile,
    }),
    new_value: JSON.stringify({
      name: input.name,
      mobile: input.mobile,
      mobile_changed: mobileChanged,
    }),
    ip_address: ip,
    user_agent: userAgent,
  });

  return {
    id: Number(updated?.id ?? customer.id),
    name: formatFullName(
      updated?.first_name ? String(updated.first_name) : null,
      updated?.last_name ? String(updated.last_name) : null,
    ),
    mobile: updated?.mobile ? String(updated.mobile) : null,
    mobile_verified: Boolean(updated?.mobile_verified),
    updated_at: toIso(updated?.updated_at),
    message: 'Profile updated.',
  };
}

export async function sendEmailChangeOtp(
  customer: AuthenticatedCustomer,
  newEmail: string,
  ip: string,
) {
  if (newEmail.toLowerCase() === customer.email.toLowerCase()) {
    throw new BadRequestError('New email must be different from your current email.');
  }

  await Promise.all([
    checkRateLimit(`cp04:emailchange:cus:${customer.id}`, OTP_MAX_PER_EMAIL_PER_HOUR, 3600),
    checkRateLimit(`cp04:emailchange:ip:${ip}`, OTP_MAX_PER_IP_PER_HOUR, 3600),
  ]);

  const conflict = await db('customers')
    .whereRaw('LOWER(email) = ?', [newEmail.toLowerCase()])
    .whereNot('id', customer.id)
    .whereNull('deleted_at')
    .first();
  if (conflict) {
    throw new ConflictError('This email address is already registered to another account.');
  }

  const otp = generateSixDigitOtp();
  const otpHash = await hashPassword(otp);
  const otpToken = generateOpaqueToken(24);
  const expiresAt = new Date(Date.now() + OTP_EXPIRY_SECONDS * 1000);
  const nextResendAt = new Date(Date.now() + OTP_RESEND_COOLDOWN_SECONDS * 1000);

  await db('otp_verifications').insert({
    entity_type: 'customer',
    entity_id: customer.id,
    identifier: newEmail.toLowerCase(),
    otp_hash: otpHash,
    purpose: OTP_PURPOSE_EMAIL_CHANGE,
    attempts: 0,
    expires_at: expiresAt,
    last_sent_at: db.fn.now(),
    token: otpToken,
    metadata: JSON.stringify({ customer_id: customer.id, new_email: newEmail.toLowerCase() }),
  });

  await emailService.queueEmailSafe({
    to: newEmail,
    ...emailTemplates.emailChangeOtp({
      name: customer.name,
      code: otp,
      expiresMinutes: OTP_EXPIRY_MINUTES,
    }),
    metadata: { purpose: OTP_PURPOSE_EMAIL_CHANGE, customerId: customer.id },
  });

  return {
    otp_token: otpToken,
    message: `OTP sent to ${newEmail}`,
    expires_in_seconds: OTP_EXPIRY_SECONDS,
    next_resend_at: nextResendAt.toISOString(),
  };
}

export async function verifyEmailChangeOtp(
  customer: AuthenticatedCustomer,
  otpToken: string,
  otp: string,
  ip: string,
  userAgent: string | null,
) {
  const row = await db('otp_verifications')
    .where({ token: otpToken, purpose: OTP_PURPOSE_EMAIL_CHANGE, entity_id: customer.id })
    .first();

  if (!row) {
    throw new NotFoundError('Email verification session not found.');
  }
  if (row.verified_at) {
    throw new ConflictError('This verification code was already used.', 'already_verified');
  }
  if (new Date(row.expires_at as string | Date).getTime() < Date.now()) {
    throw new AppError('OTP has expired. Please request a new one.', {
      statusCode: 410,
      code: 'otp_expired',
    });
  }
  if (Number(row.attempts) >= OTP_MAX_ATTEMPTS) {
    throw new AppError('Too many incorrect attempts. Please request a new OTP.', {
      statusCode: HTTP_STATUS.TOO_MANY_REQUESTS,
      code: 'too_many_attempts',
    });
  }

  const matched = await verifyPassword(otp, String(row.otp_hash));
  if (!matched) {
    await db('otp_verifications').where({ id: row.id }).increment('attempts', 1);
    throw new BadRequestError('Invalid OTP code.');
  }

  const newEmail = String(row.identifier).toLowerCase();

  await withTransaction(async (trx) => {
    const conflict = await trx('customers')
      .whereRaw('LOWER(email) = ?', [newEmail])
      .whereNot('id', customer.id)
      .whereNull('deleted_at')
      .first();
    if (conflict) {
      throw new ConflictError('This email address is already registered.');
    }

    await trx('customers').where({ id: customer.id }).update({
      email: newEmail,
      email_verified: true,
      updated_at: trx.fn.now(),
    });
    await trx('otp_verifications').where({ id: row.id }).update({ verified_at: trx.fn.now() });
    await trx('audit_logs').insert({
      user_type: 'customer',
      user_id: customer.id,
      entity_type: 'customer',
      entity_id: customer.id,
      action: 'email_change',
      old_value: JSON.stringify({ email: customer.email }),
      new_value: JSON.stringify({ email: newEmail }),
      ip_address: ip,
      user_agent: userAgent,
    });
  });

  return {
    email: newEmail,
    email_verified: true,
    message: 'Email updated successfully. Use your new email for future logins.',
  };
}
