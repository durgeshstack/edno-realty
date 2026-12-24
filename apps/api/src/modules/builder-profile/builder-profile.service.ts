import crypto from 'node:crypto';
import { db } from '../../core/database/index.js';
import { emailService } from '../../core/email/index.js';
import {
  AppError,
  BadRequestError,
  ConflictError,
  NotFoundError,
  UnauthorizedError,
} from '../../core/errors/index.js';
import { hashToken } from '../../core/security/index.js';
import {
  resolveBuilderScope,
  type BuilderScope,
} from '../builder-dashboard/builder-dashboard.service.js';
import type {
  UpdateCompanyInfoInput,
  UpdateContactDetailsInput,
} from './builder-profile.schema.js';

export { resolveBuilderScope };
export type { BuilderScope };

export interface RequestAuditMeta {
  ipAddress?: string;
  userAgent?: string;
}

function toIsoOrNull(v: unknown): string | null {
  if (!v) return null;
  if (v instanceof Date) return v.toISOString();
  if (typeof v === 'string') return v;
  return null;
}

export async function getBuilderMappedCitiesList(scope: BuilderScope) {
  const rows = (await db('builder_city_mappings as bcm')
    .join('cities as c', 'c.id', 'bcm.city_id')
    .leftJoin('states as s', 's.id', 'c.state_id')
    .where('bcm.builder_id', scope.id)
    .where('bcm.status', 'active')
    .where('c.status', 'active')
    .whereNull('c.deleted_at')
    .select('c.id', 'c.name', 's.code as state_code', 'bcm.created_at as mapped_since')
    .orderBy('c.name', 'asc')) as Array<Record<string, unknown>>;

  return {
    cities: rows.map((r) => ({
      id: Number(r.id),
      name: String(r.name),
      state_code: String(r.state_code ?? ''),
      mapped_since: toIsoOrNull(r.mapped_since),
    })),
    total: rows.length,
  };
}

export async function getBuilderProfile(scope: BuilderScope) {
  const [builder, citiesRes] = await Promise.all([
    db('builders').where({ id: scope.id }).whereNull('deleted_at').first(),
    getBuilderMappedCitiesList(scope),
  ]);

  if (!builder) {
    throw new NotFoundError('Builder profile not found.');
  }

  const b = builder as Record<string, unknown>;
  const agreementUrl = b.agreement_document_url ? String(b.agreement_document_url) : null;
  const fileName = agreementUrl ? agreementUrl.split('/').pop()?.split('?')[0] || 'agreement.pdf' : null;

  return {
    id: Number(b.id),
    builder_code: String(b.builder_code),
    name: String(b.name),
    type: String(b.type ?? 'local'),
    gstin: b.gstin ? String(b.gstin) : null,
    pan: b.pan ? String(b.pan) : null,
    rera_number: b.rera_number ? String(b.rera_number) : null,
    status: String(b.status),
    onboarded_at: toIsoOrNull(b.created_at),
    contacts: {
      authorized_contact: b.authorized_contact ? String(b.authorized_contact) : '',
      contact_mobile: b.contact_mobile ? String(b.contact_mobile) : '',
      contact_email: b.contact_email ? String(b.contact_email) : '',
      login_email: String(b.login_email),
      login_email_verified: Boolean(b.email_verified_at),
      email_verified_at: toIsoOrNull(b.email_verified_at),
    },
    agreement: {
      uploaded: Boolean(agreementUrl),
      file_name: fileName,
      signed_at: toIsoOrNull(b.agreement_signed_at),
    },
    mapped_cities: citiesRes.cities,
    security: {
      twofa_enabled: Boolean(b.twofa_enabled),
      password_changed_at: toIsoOrNull(b.password_changed_at),
      last_login_at: toIsoOrNull(b.last_login_at),
      last_login_ip: b.last_login_ip ? String(b.last_login_ip) : null,
    },
  };
}

export async function updateBuilderCompanyInfo(
  scope: BuilderScope,
  rawBody: Record<string, unknown>,
  input: UpdateCompanyInfoInput,
  meta: RequestAuditMeta,
) {
  const lockedFields = ['gstin', 'pan', 'builder_code', 'status'] as const;
  const attempted = lockedFields.filter((f) => rawBody[f] !== undefined);
  if (attempted.length > 0) {
    throw new BadRequestError(
      `Locked compliance fields cannot be modified: ${attempted.join(', ')}. Contact Super Admin.`,
    );
  }

  const existing = (await db('builders').where({ id: scope.id }).first()) as
    | Record<string, unknown>
    | undefined;

  await db('builders')
    .where({ id: scope.id })
    .update({
      name: input.name,
      type: input.type,
      rera_number: input.rera_number ?? null,
      updated_at: new Date(),
    });

  await db('audit_logs').insert({
    user_type: 'builder',
    user_id: scope.id,
    entity_type: 'builder',
    entity_id: scope.id,
    action: 'update',
    old_value: existing
      ? JSON.stringify({
          name: existing.name,
          type: existing.type,
          rera_number: existing.rera_number,
        })
      : null,
    new_value: JSON.stringify(input),
    ip_address: meta.ipAddress ?? null,
    user_agent: meta.userAgent ?? null,
  });

  return {
    profile: await getBuilderProfile(scope),
    message: 'Company info updated',
  };
}

export async function updateBuilderContactDetails(
  scope: BuilderScope,
  input: UpdateContactDetailsInput,
  meta: RequestAuditMeta,
) {
  const existing = (await db('builders').where({ id: scope.id }).first()) as
    | Record<string, unknown>
    | undefined;

  await db('builders')
    .where({ id: scope.id })
    .update({
      authorized_contact: input.authorized_contact,
      contact_mobile: input.contact_mobile,
      contact_email: input.contact_email,
      updated_at: new Date(),
    });

  await db('audit_logs').insert({
    user_type: 'builder',
    user_id: scope.id,
    entity_type: 'builder',
    entity_id: scope.id,
    action: 'update',
    old_value: existing
      ? JSON.stringify({
          authorized_contact: existing.authorized_contact,
          contact_mobile: existing.contact_mobile,
          contact_email: existing.contact_email,
        })
      : null,
    new_value: JSON.stringify(input),
    ip_address: meta.ipAddress ?? null,
    user_agent: meta.userAgent ?? null,
  });

  return {
    profile: await getBuilderProfile(scope),
    message: 'Contact details updated',
  };
}

async function assertEmailGloballyUnique(email: string, excludeBuilderId: number): Promise<void> {
  const normalized = email.trim().toLowerCase();
  const [userDup, partnerDup, builderDup] = await Promise.all([
    db('users').whereRaw('LOWER(email) = ?', [normalized]).whereNull('deleted_at').first(),
    db('partners').whereRaw('LOWER(email) = ?', [normalized]).whereNull('deleted_at').first(),
    db('builders')
      .whereRaw('LOWER(login_email) = ?', [normalized])
      .whereNot({ id: excludeBuilderId })
      .whereNull('deleted_at')
      .first(),
  ]);

  if (userDup || partnerDup || builderDup) {
    throw new ConflictError('This email address is already registered to another account.');
  }
}

export async function sendBuilderLoginEmailOtp(scope: BuilderScope, newLoginEmail: string) {
  const normalized = newLoginEmail.trim().toLowerCase();
  if (scope.email && scope.email.toLowerCase() === normalized) {
    throw new BadRequestError('New login email must be different from your current login email.');
  }

  await assertEmailGloballyUnique(normalized, scope.id);

  // Rate limit: max 5 per hour
  const oneHourAgo = new Date(Date.now() - 3600_000);
  const rateRow = (await db('otp_verifications')
    .where({
      entity_type: 'builder',
      entity_id: scope.id,
      purpose: 'login_email_change',
    })
    .where('created_at', '>=', oneHourAgo)
    .count('* as cnt')
    .first()) as { cnt?: unknown } | undefined;

  if (Number(rateRow?.cnt ?? 0) >= 5) {
    throw new AppError('Too many OTP requests. Please try again in an hour.', {
      statusCode: 429,
      code: 'RATE_LIMIT_EXCEEDED',
    });
  }

  const code = String(crypto.randomInt(100000, 1000000));
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 10 * 60 * 1000);

  await db('otp_verifications')
    .where({
      entity_type: 'builder',
      entity_id: scope.id,
      purpose: 'login_email_change',
    })
    .whereNull('verified_at')
    .update({ expires_at: now });

  await db('otp_verifications').insert({
    entity_type: 'builder',
    entity_id: scope.id,
    identifier: normalized,
    otp_hash: hashToken(code),
    purpose: 'login_email_change',
    attempts: 0,
    expires_at: expiresAt,
  });

  await emailService.queueEmailSafe({
    to: normalized,
    subject: 'Verify your new Edno Realty login email',
    text: `Hi ${scope.name}, your 6-digit verification code to change your login email is: ${code}. Valid for 10 minutes.`,
    html: `<p>Hi ${scope.name},</p><p>Your 6-digit verification code to change your login email is: <strong>${code}</strong></p><p>Valid for 10 minutes.</p>`,
  });

  return {
    sent_to: normalized,
    expires_in_seconds: 600,
    message: `Verification OTP sent to ${normalized}.`,
  };
}

export async function verifyBuilderLoginEmailOtp(
  scope: BuilderScope,
  newLoginEmail: string,
  otp: string,
  meta: RequestAuditMeta,
) {
  const normalized = newLoginEmail.trim().toLowerCase();
  const record = await db('otp_verifications')
    .where({
      entity_type: 'builder',
      entity_id: scope.id,
      identifier: normalized,
      purpose: 'login_email_change',
    })
    .whereNull('verified_at')
    .orderBy('created_at', 'desc')
    .first();

  if (!record) {
    throw new BadRequestError('No pending verification found. Please request a new OTP.');
  }

  if (new Date(String(record.expires_at)).getTime() <= Date.now()) {
    throw new BadRequestError('OTP expired. Please request a new one.');
  }

  if (Number(record.attempts ?? 0) >= 3) {
    throw new AppError('Maximum 3 OTP attempts exceeded. Please request a new OTP.', {
      statusCode: 429,
      code: 'RATE_LIMIT_EXCEEDED',
    });
  }

  if (record.otp_hash !== hashToken(otp.trim())) {
    await db('otp_verifications').where({ id: record.id }).increment('attempts', 1);
    throw new UnauthorizedError('Invalid verification code.');
  }

  await assertEmailGloballyUnique(normalized, scope.id);

  const now = new Date();
  await db('otp_verifications').where({ id: record.id }).update({ verified_at: now });
  await db('builders')
    .where({ id: scope.id })
    .update({
      login_email: normalized,
      email_verified_at: now,
      updated_at: now,
    });

  await db('audit_logs').insert({
    user_type: 'builder',
    user_id: scope.id,
    entity_type: 'builder',
    entity_id: scope.id,
    action: 'email_change',
    old_value: JSON.stringify({ login_email: scope.email }),
    new_value: JSON.stringify({ login_email: normalized }),
    ip_address: meta.ipAddress ?? null,
    user_agent: meta.userAgent ?? null,
  });

  return {
    login_email: normalized,
    message: 'Login email updated successfully',
  };
}

export async function downloadBuilderAgreement(scope: BuilderScope, meta: RequestAuditMeta) {
  const builder = (await db('builders')
    .where({ id: scope.id })
    .whereNull('deleted_at')
    .select('agreement_document_url', 'agreement_signed_at')
    .first()) as Record<string, unknown> | undefined;

  if (!builder || !builder.agreement_document_url) {
    throw new NotFoundError('No agreement document uploaded yet. Contact Super Admin.', 'no_agreement');
  }

  const signedUrl = String(builder.agreement_document_url);
  const fileName = signedUrl.split('/').pop()?.split('?')[0] || 'agreement.pdf';

  await db('audit_logs').insert({
    user_type: 'builder',
    user_id: scope.id,
    entity_type: 'builder',
    entity_id: scope.id,
    action: 'agreement_download',
    new_value: JSON.stringify({ file_name: fileName }),
    ip_address: meta.ipAddress ?? null,
    user_agent: meta.userAgent ?? null,
  });

  return {
    signed_url: signedUrl,
    expires_in: 300,
    file_name: fileName,
    uploaded_at: toIsoOrNull(builder.agreement_signed_at),
  };
}

export async function resendBuilderEmailVerification(scope: BuilderScope) {
  const builder = (await db('builders')
    .where({ id: scope.id })
    .whereNull('deleted_at')
    .select('login_email', 'email_verified_at')
    .first()) as Record<string, unknown> | undefined;

  if (!builder) {
    throw new NotFoundError('Builder not found.');
  }
  if (builder.email_verified_at) {
    return { sent: false, message: 'Login email is already verified.' };
  }

  const loginEmail = String(builder.login_email);
  const code = String(crypto.randomInt(100000, 1000000));
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 10 * 60 * 1000);

  await db('otp_verifications').insert({
    entity_type: 'builder',
    entity_id: scope.id,
    identifier: loginEmail.toLowerCase(),
    otp_hash: hashToken(code),
    purpose: 'login_email_verify',
    attempts: 0,
    expires_at: expiresAt,
  });

  await emailService.queueEmailSafe({
    to: loginEmail,
    subject: 'Verify your Edno Realty builder email',
    text: `Hi ${scope.name}, your email verification code is: ${code}. Valid for 10 minutes.`,
    html: `<p>Hi ${scope.name},</p><p>Your email verification code is: <strong>${code}</strong></p>`,
  });

  return { sent: true, message: `Verification code sent to ${loginEmail}.` };
}
