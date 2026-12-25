import crypto from 'node:crypto';
import { env } from '../../config/env.js';
import { db } from '../../core/database/index.js';
import { emailService, emailTemplates } from '../../core/email/index.js';
import {
  AppError,
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../core/errors/index.js';
import { storageService } from '../../core/storage/index.js';
import { hashToken } from '../../core/security/index.js';
import type { PartnerScope } from '../partner-dashboard/partner-dashboard.service.js';
import { maskBankAccountNumber } from '../partner-payouts/partner-payouts.service.js';

const OTP_EXPIRY_MS = 10 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 3;
const OTP_HOURLY_LIMIT = 5;
const REFERRAL_COOLDOWN_DAYS = 30;

function generateSixDigitOtp(): string {
  return String(crypto.randomInt(100000, 1000000));
}

const KYC_DOC_KEY_MAP = {
  pan_card: 'pan_image_url',
  aadhaar_id: 'aadhaar_image_url',
  business_proof: 'business_proof_url',
  rera_cert: 'rera_cert_url',
} as const;

export type KycDocType = keyof typeof KYC_DOC_KEY_MAP;

function toIso(v: unknown): string | null {
  if (!v) return null;
  if (v instanceof Date) return v.toISOString();
  return String(v);
}

function cap(s: string): string {
  return s ? s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, ' ') : '';
}

async function getReferralFrequencyDays(): Promise<number> {
  try {
    const row = await db('settings')
      .where({ key: 'partner.referral_code_change_frequency_days' })
      .first();
    const val = Number(row?.value);
    if (Number.isFinite(val) && val > 0) return val;
  } catch {
    // default
  }
  return REFERRAL_COOLDOWN_DAYS;
}

async function getLatestReferralChangeAt(partnerId: number): Promise<Date | null> {
  const log = await db('audit_logs')
    .where({ entity_type: 'partner', entity_id: partnerId, action: 'referral_code_change' })
    .orderBy('created_at', 'desc')
    .select('created_at')
    .first();
  if (!log?.created_at) return null;
  return log.created_at instanceof Date ? log.created_at : new Date(String(log.created_at));
}

async function enforceOtpRateLimit(partnerId: number, purpose: string): Promise<void> {
  const latest = await db('otp_verifications')
    .where({ entity_type: 'partner', entity_id: partnerId, purpose })
    .orderBy('created_at', 'desc')
    .select('created_at')
    .first();
  if (latest?.created_at) {
    const sentAt =
      latest.created_at instanceof Date ? latest.created_at : new Date(String(latest.created_at));
    const elapsedMs = Date.now() - sentAt.getTime();
    if (elapsedMs < 60 * 1000) {
      const waitSec = Math.ceil((60 * 1000 - elapsedMs) / 1000);
      throw new AppError(`Please wait ${waitSec} seconds before requesting another OTP.`, {
        statusCode: 429,
        code: 'RATE_LIMIT_EXCEEDED',
      });
    }
  }

  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
  const row = await db('otp_verifications')
    .where({ entity_type: 'partner', entity_id: partnerId, purpose })
    .where('created_at', '>=', oneHourAgo)
    .count('* as cnt')
    .first();
  if (Number(row?.cnt ?? 0) >= OTP_HOURLY_LIMIT) {
    throw new AppError('Too many OTP requests. Please try again after 1 hour.', {
      statusCode: 429,
      code: 'RATE_LIMIT_EXCEEDED',
    });
  }
}

async function verifyPartnerOtp(
  partnerId: number,
  identifier: string,
  purpose: string,
  otp: string,
): Promise<void> {
  const record = await db('otp_verifications')
    .where({
      entity_type: 'partner',
      entity_id: partnerId,
      identifier,
      purpose,
    })
    .whereNull('verified_at')
    .orderBy('created_at', 'desc')
    .first();

  if (!record) {
    throw new BadRequestError('Invalid or expired OTP.');
  }

  const expiresAt = record.expires_at instanceof Date ? record.expires_at : new Date(String(record.expires_at));
  if (expiresAt.getTime() < Date.now()) {
    throw new AppError('OTP has expired. Please request a new one.', {
      statusCode: 410,
      code: 'OTP_EXPIRED',
    });
  }

  if (Number(record.attempts ?? 0) >= OTP_MAX_ATTEMPTS) {
    throw new AppError('Maximum OTP verification attempts exceeded. Please request a new OTP.', {
      statusCode: 429,
      code: 'RATE_LIMIT_EXCEEDED',
    });
  }

  if (String(record.otp_hash) !== hashToken(otp)) {
    await db('otp_verifications').where({ id: record.id }).increment('attempts', 1);
    throw new BadRequestError('Invalid OTP code.');
  }

  await db('otp_verifications').where({ id: record.id }).update({ verified_at: new Date() });
}

async function notifySuperAdmins(title: string, message: string, data: Record<string, unknown>) {
  try {
    const admins = await db('users as u')
      .join('roles as r', 'r.id', 'u.role_id')
      .where('r.slug', 'super_admin')
      .where('u.is_active', true)
      .select('u.id');
    if (admins.length > 0) {
      const refId =
        typeof data.partner_id === 'number' && Number.isFinite(data.partner_id)
          ? data.partner_id
          : null;
      await db('notifications').insert(
        admins.map((a: Record<string, unknown>) => ({
          user_id: Number(a.id),
          type: 'partner_profile_review',
          title,
          message,
          reference_type: typeof data.reference_type === 'string' ? data.reference_type : 'partner',
          reference_id: refId,
        })),
      );
    }
  } catch {
    // Non-blocking
  }
}

export async function getPartnerProfile(scope: PartnerScope) {
  const [partner, cities, lastRefChange, freqDays] = await Promise.all([
    db('partners').where({ id: scope.id }).whereNull('deleted_at').first(),
    db('partner_city_mappings as pcm')
      .join('cities as c', 'c.id', 'pcm.city_id')
      .leftJoin('states as s', 's.id', 'c.state_id')
      .where('pcm.partner_id', scope.id)
      .select('c.id', 'c.name', 's.code as state_code', 'pcm.created_at as mapped_since')
      .orderBy('c.name', 'asc'),
    getLatestReferralChangeAt(scope.id),
    getReferralFrequencyDays(),
  ]);

  if (!partner) {
    throw new NotFoundError('Partner profile not found.');
  }

  const nextChangeAllowedAt = lastRefChange
    ? new Date(lastRefChange.getTime() + freqDays * 24 * 60 * 60 * 1000)
    : null;
  const canCustomizeReferral = !nextChangeAllowedAt || nextChangeAllowedAt.getTime() <= Date.now();
  const kycStatus = String(partner.kyc_status ?? 'pending');
  const category = String(partner.category ?? 'individual');
  const referralCode = String(partner.referral_code ?? scope.referral_code);

  const kycDocs =
    partner.kyc_documents && typeof partner.kyc_documents === 'object'
      ? (partner.kyc_documents as Record<string, unknown>)
      : {};

  return {
    id: Number(partner.id),
    partner_code: String(partner.partner_code),
    referral_code: referralCode,
    share_link: `${env.CORS_ORIGIN.split(',')[0]?.trim() || 'http://localhost:3000'}?ref=${encodeURIComponent(referralCode)}`,
    referral_code_changed_at: lastRefChange ? lastRefChange.toISOString() : null,
    referral_code_next_change_allowed_at: nextChangeAllowedAt ? nextChangeAllowedAt.toISOString() : null,
    category,
    category_display: cap(category),
    name: String(partner.name),
    status: String(partner.status),
    status_display: cap(String(partner.status)),
    email: partner.email ? String(partner.email) : null,
    mobile: String(partner.mobile),
    email_verified: Boolean(partner.email_verified),
    mobile_verified: Boolean(partner.mobile_verified),
    pan: partner.pan ? String(partner.pan) : null,
    pan_verified: Boolean(partner.pan_verified),
    kyc_status: kycStatus,
    kyc_status_display: cap(kycStatus),
    kyc_documents: {
      pan_image_url: kycDocs.pan_image_url ? String(kycDocs.pan_image_url) : null,
      aadhaar_image_url: kycDocs.aadhaar_image_url ? String(kycDocs.aadhaar_image_url) : null,
      business_proof_url: kycDocs.business_proof_url ? String(kycDocs.business_proof_url) : null,
      rera_cert_url: kycDocs.rera_cert_url ? String(kycDocs.rera_cert_url) : null,
      uploaded_at: kycDocs.uploaded_at ? String(kycDocs.uploaded_at) : null,
    },
    bank_details: {
      bank_name: partner.bank_name ? String(partner.bank_name) : null,
      account_holder: partner.bank_account_name ? String(partner.bank_account_name) : null,
      account_number: maskBankAccountNumber(partner.bank_account_number as string | undefined),
      ifsc: partner.bank_ifsc ? String(partner.bank_ifsc) : null,
      verified: Boolean(partner.bank_verified),
    },
    business_info:
      category === 'professional'
        ? {
            business_name: partner.business_name ? String(partner.business_name) : null,
            gstin: partner.gstin ? String(partner.gstin) : null,
            business_address: partner.business_address ? String(partner.business_address) : null,
            rera_agent_number: partner.rera_agent_number ? String(partner.rera_agent_number) : null,
          }
        : null,
    mapped_cities: cities.map((c: Record<string, unknown>) => ({
      id: Number(c.id),
      name: String(c.name),
      state_code: c.state_code ? String(c.state_code) : '',
      mapped_since: toIso(c.mapped_since),
    })),
    approved_at: toIso(partner.approved_at),
    actions_available: {
      can_edit_basic_info: true,
      can_change_email: true,
      can_change_mobile: true,
      can_edit_business_info: category === 'professional',
      can_edit_bank_details: true,
      can_reupload_kyc: kycStatus === 'rejected',
      can_customize_referral_code: canCustomizeReferral,
      can_edit_pan: false,
      can_edit_category: false,
      can_edit_partner_code: false,
      can_change_city_mapping: false,
    },
  };
}

export async function updatePartnerBasicInfo(
  scope: PartnerScope,
  actorUserId: number,
  name: string,
) {
  const existing = await db('partners').where({ id: scope.id }).select('name').first();
  const [updated] = await db('partners')
    .where({ id: scope.id })
    .update({ name, updated_at: db.fn.now() })
    .returning(['name', 'updated_at']);

  await db('audit_logs').insert({
    user_type: 'user',
    user_id: actorUserId,
    entity_type: 'partner',
    entity_id: scope.id,
    action: 'update',
    old_value: JSON.stringify({ name: existing?.name ?? null }),
    new_value: JSON.stringify({ name }),
  });

  return {
    name: String(updated?.name ?? name),
    updated_at: toIso(updated?.updated_at) ?? new Date().toISOString(),
    message: 'Profile updated.',
  };
}

export async function sendPartnerEmailChangeOtp(scope: PartnerScope, newEmail: string) {
  const normalized = newEmail.toLowerCase();
  if (scope.email && scope.email.toLowerCase() === normalized) {
    throw new BadRequestError('New email must be different from your current email.');
  }

  const dup = await db('partners')
    .whereRaw('LOWER(email) = ?', [normalized])
    .whereNot({ id: scope.id })
    .whereNull('deleted_at')
    .first();
  if (dup) {
    throw new ConflictError('This email address is already registered with another partner.');
  }

  await enforceOtpRateLimit(scope.id, 'email_change');

  const code = generateSixDigitOtp();
  await db('otp_verifications').insert({
    entity_type: 'partner',
    entity_id: scope.id,
    identifier: normalized,
    otp_hash: hashToken(code),
    purpose: 'email_change',
    attempts: 0,
    expires_at: new Date(Date.now() + OTP_EXPIRY_MS),
  });

  await emailService.queueEmail({
    to: normalized,
    ...emailTemplates.emailChangeOtp({
      name: scope.name,
      code,
      expiresMinutes: 10,
    }),
  });

  return {
    message: `OTP sent to ${normalized}`,
    expires_in_seconds: 600,
    next_resend_at: new Date(Date.now() + 60 * 1000).toISOString(),
  };
}

export async function verifyPartnerEmailChangeOtp(
  scope: PartnerScope,
  actorUserId: number,
  newEmail: string,
  otp: string,
) {
  const normalized = newEmail.toLowerCase();
  await verifyPartnerOtp(scope.id, normalized, 'email_change', otp);

  const dup = await db('partners')
    .whereRaw('LOWER(email) = ?', [normalized])
    .whereNot({ id: scope.id })
    .whereNull('deleted_at')
    .first();
  if (dup) {
    throw new ConflictError('This email address is already registered with another partner.');
  }

  await db('partners')
    .where({ id: scope.id })
    .update({ email: normalized, email_verified: true, updated_at: db.fn.now() });

  await db('audit_logs').insert({
    user_type: 'user',
    user_id: actorUserId,
    entity_type: 'partner',
    entity_id: scope.id,
    action: 'email_change',
    old_value: JSON.stringify({ email: scope.email }),
    new_value: JSON.stringify({ email: normalized }),
  });

  return {
    email: normalized,
    email_verified: true,
    message: 'Email updated successfully.',
  };
}

export async function sendPartnerMobileChangeOtp(scope: PartnerScope, newMobile: string) {
  if (!scope.email) {
    throw new BadRequestError('A verified email address is required to receive mobile change OTP.');
  }

  const dup = await db('partners')
    .where({ mobile: newMobile })
    .whereNot({ id: scope.id })
    .whereNull('deleted_at')
    .first();
  if (dup) {
    throw new ConflictError('This mobile number is already registered with another partner.');
  }

  await enforceOtpRateLimit(scope.id, 'mobile_change');

  const code = generateSixDigitOtp();
  await db('otp_verifications').insert({
    entity_type: 'partner',
    entity_id: scope.id,
    identifier: newMobile,
    otp_hash: hashToken(code),
    purpose: 'mobile_change',
    attempts: 0,
    expires_at: new Date(Date.now() + OTP_EXPIRY_MS),
  });

  await emailService.queueEmail({
    to: scope.email,
    ...emailTemplates.emailChangeOtp({
      name: scope.name,
      code,
      expiresMinutes: 10,
    }),
  });

  return {
    message: `OTP sent to your current email (${scope.email})`,
    expires_in_seconds: 600,
    next_resend_at: new Date(Date.now() + 60 * 1000).toISOString(),
  };
}

export async function verifyPartnerMobileChangeOtp(
  scope: PartnerScope,
  actorUserId: number,
  newMobile: string,
  otp: string,
) {
  await verifyPartnerOtp(scope.id, newMobile, 'mobile_change', otp);

  const dup = await db('partners')
    .where({ mobile: newMobile })
    .whereNot({ id: scope.id })
    .whereNull('deleted_at')
    .first();
  if (dup) {
    throw new ConflictError('This mobile number is already registered with another partner.');
  }

  const existing = await db('partners').where({ id: scope.id }).select('mobile').first();

  await db('partners')
    .where({ id: scope.id })
    .update({ mobile: newMobile, mobile_verified: true, updated_at: db.fn.now() });

  await db('audit_logs').insert({
    user_type: 'user',
    user_id: actorUserId,
    entity_type: 'partner',
    entity_id: scope.id,
    action: 'mobile_change',
    old_value: JSON.stringify({ mobile: existing?.mobile ?? null }),
    new_value: JSON.stringify({ mobile: newMobile }),
  });

  return {
    mobile: newMobile,
    mobile_verified: true,
    message: 'Mobile updated successfully.',
  };
}

export async function updatePartnerBusinessInfo(
  scope: PartnerScope,
  actorUserId: number,
  input: {
    business_name?: string;
    gstin?: string;
    business_address?: string;
    rera_agent_number?: string;
  },
) {
  if (scope.category !== 'professional') {
    throw new ForbiddenError('Business info is only applicable for professional partners.');
  }

  const updatePayload: Record<string, unknown> = { updated_at: db.fn.now() };
  if (input.business_name !== undefined) updatePayload.business_name = input.business_name || null;
  if (input.gstin !== undefined) updatePayload.gstin = input.gstin || null;
  if (input.business_address !== undefined) updatePayload.business_address = input.business_address || null;
  if (input.rera_agent_number !== undefined) updatePayload.rera_agent_number = input.rera_agent_number || null;

  const [updated] = await db('partners')
    .where({ id: scope.id })
    .update(updatePayload)
    .returning(['business_name', 'gstin', 'business_address', 'rera_agent_number', 'updated_at']);

  await db('audit_logs').insert({
    user_type: 'user',
    user_id: actorUserId,
    entity_type: 'partner',
    entity_id: scope.id,
    action: 'update',
    old_value: null,
    new_value: JSON.stringify(input),
  });

  return {
    business_name: updated?.business_name ? String(updated.business_name) : null,
    gstin: updated?.gstin ? String(updated.gstin) : null,
    business_address: updated?.business_address ? String(updated.business_address) : null,
    rera_agent_number: updated?.rera_agent_number ? String(updated.rera_agent_number) : null,
    updated_at: toIso(updated?.updated_at) ?? new Date().toISOString(),
    message: 'Business info updated.',
  };
}

export async function updatePartnerBankDetails(
  scope: PartnerScope,
  actorUserId: number,
  input: {
    bank_name: string;
    account_holder: string;
    account_number: string;
    ifsc: string;
  },
) {
  await db('partners')
    .where({ id: scope.id })
    .update({
      bank_name: input.bank_name,
      bank_account_name: input.account_holder,
      bank_account_number: input.account_number,
      bank_ifsc: input.ifsc.toUpperCase(),
      bank_verified: false,
      updated_at: db.fn.now(),
    });

  await db('audit_logs').insert({
    user_type: 'user',
    user_id: actorUserId,
    entity_type: 'partner',
    entity_id: scope.id,
    action: 'bank_update',
    old_value: null,
    new_value: JSON.stringify({
      bank_name: input.bank_name,
      account_holder: input.account_holder,
      account_number_masked: maskBankAccountNumber(input.account_number),
      ifsc: input.ifsc.toUpperCase(),
    }),
  });

  await notifySuperAdmins(
    `Bank Details Re-verification Required: ${scope.name}`,
    `${scope.name} (${scope.partner_code}) updated bank details and requires re-verification.`,
    { partner_id: scope.id },
  );

  return {
    bank_details: {
      bank_name: input.bank_name,
      account_holder: input.account_holder,
      account_number: maskBankAccountNumber(input.account_number),
      ifsc: input.ifsc.toUpperCase(),
      verified: false,
    },
    message: 'Bank details updated. Re-verification required before next payout.',
    warning: 'Super Admin will verify your bank details. Until then, payout requests will be blocked.',
  };
}

export async function reuploadPartnerKycDoc(
  scope: PartnerScope,
  actorUserId: number,
  docType: KycDocType,
  file: { filename: string; mimetype: string; buffer: Buffer },
) {
  const partner = await db('partners').where({ id: scope.id }).first();
  if (!partner) {
    throw new NotFoundError('Partner not found.');
  }

  if (String(partner.kyc_status) !== 'rejected') {
    throw new ForbiddenError('KYC document re-upload is only permitted when KYC is rejected.');
  }

  const allowedMime = ['application/pdf', 'image/jpeg', 'image/png'];
  if (!allowedMime.includes(file.mimetype)) {
    throw new ValidationError('Only PDF, JPG, and PNG files are allowed.');
  }
  if (file.buffer.length > 5 * 1024 * 1024) {
    throw new ValidationError('File size must not exceed 5 MB.');
  }

  const stored = await storageService.uploadFile({
    category: 'documents',
    originalName: file.filename,
    mimeType: file.mimetype,
    buffer: file.buffer,
    uploadedBy: String(actorUserId),
    metadata: { partner_id: scope.id, doc_type: docType },
  });

  const existingDocs =
    partner.kyc_documents && typeof partner.kyc_documents === 'object'
      ? ({ ...(partner.kyc_documents as Record<string, unknown>) } as Record<string, unknown>)
      : {};

  const docUrlKey = KYC_DOC_KEY_MAP[docType];
  const fileUrl = `/api/v1/partner/profile/kyc/${docType}/download`;
  existingDocs[docUrlKey] = fileUrl;
  existingDocs[`${docType}_file_id`] = stored.id;
  existingDocs.uploaded_at = new Date().toISOString();

  await db('partners')
    .where({ id: scope.id })
    .update({
      kyc_documents: JSON.stringify(existingDocs),
      kyc_status: 'pending',
      updated_at: db.fn.now(),
    });

  await db('audit_logs').insert({
    user_type: 'user',
    user_id: actorUserId,
    entity_type: 'partner',
    entity_id: scope.id,
    action: 'kyc_reupload',
    old_value: null,
    new_value: JSON.stringify({ doc_type: docType, file_id: stored.id }),
  });

  await notifySuperAdmins(
    `KYC Re-uploaded: ${scope.name}`,
    `${scope.name} re-uploaded ${docType.replace(/_/g, ' ')} for review.`,
    { partner_id: scope.id, doc_type: docType },
  );

  return {
    doc_type: docType,
    doc_url: fileUrl,
    kyc_status: 'pending',
    message: 'Document uploaded. Pending Admin review.',
  };
}

export async function downloadPartnerKycDoc(
  scope: PartnerScope,
  actorUserId: number,
  docType: KycDocType,
) {
  const partner = await db('partners').where({ id: scope.id }).select('kyc_documents').first();
  const docs =
    partner?.kyc_documents && typeof partner.kyc_documents === 'object'
      ? (partner.kyc_documents as Record<string, unknown>)
      : {};

  const docUrlKey = KYC_DOC_KEY_MAP[docType];
  const docUrl = docs[docUrlKey] ? String(docs[docUrlKey]) : null;
  const fileId = docs[`${docType}_file_id`] ? String(docs[`${docType}_file_id`]) : null;

  if (!docUrl && !fileId) {
    throw new NotFoundError('KYC document not found.');
  }

  await db('audit_logs').insert({
    user_type: 'user',
    user_id: actorUserId,
    entity_type: 'partner',
    entity_id: scope.id,
    action: 'kyc_download',
    old_value: null,
    new_value: JSON.stringify({ doc_type: docType }),
  });

  if (fileId) {
    const signed = await storageService.getFileSignedUrl(fileId, 300);
    if (signed) {
      return {
        signed_url: signed,
        expires_in: 300,
        file_name: `${docType}.pdf`,
      };
    }
  }

  return {
    signed_url: docUrl ?? '',
    expires_in: 300,
    file_name: `${docType}`,
  };
}

export async function checkReferralCodeAvailability(scope: PartnerScope, code: string) {
  const upper = code.trim().toUpperCase();
  if (!/^[A-Z0-9]{6,12}$/.test(upper)) {
    throw new ValidationError('Referral code must be 6-12 uppercase alphanumeric characters.');
  }
  if (upper === scope.referral_code.toUpperCase()) {
    return {
      code: upper,
      available: false,
      message: 'This is already your current referral code.',
    };
  }

  const existing = await db('partners')
    .whereRaw('UPPER(referral_code) = ?', [upper])
    .whereNot({ id: scope.id })
    .whereNull('deleted_at')
    .first();

  return {
    code: upper,
    available: !existing,
    message: existing ? 'Code is already taken' : 'Code is available',
  };
}

export async function updatePartnerReferralCode(
  scope: PartnerScope,
  actorUserId: number,
  newCode: string,
) {
  const upper = newCode.trim().toUpperCase();
  const availability = await checkReferralCodeAvailability(scope, upper);
  if (!availability.available) {
    throw new ConflictError(availability.message, 'referral_code_unavailable');
  }

  const [lastChange, freqDays] = await Promise.all([
    getLatestReferralChangeAt(scope.id),
    getReferralFrequencyDays(),
  ]);

  if (lastChange) {
    const nextAllowed = new Date(lastChange.getTime() + freqDays * 24 * 60 * 60 * 1000);
    if (nextAllowed.getTime() > Date.now()) {
      throw new AppError(
        `Referral code can only be changed once every ${freqDays} days. Next change allowed on ${nextAllowed.toISOString().slice(0, 10)}.`,
        { statusCode: 429, code: 'FREQUENCY_LIMIT' },
      );
    }
  }

  await db('partners')
    .where({ id: scope.id })
    .update({ referral_code: upper, updated_at: db.fn.now() });

  await db('audit_logs').insert({
    user_type: 'user',
    user_id: actorUserId,
    entity_type: 'partner',
    entity_id: scope.id,
    action: 'referral_code_change',
    old_value: JSON.stringify({ referral_code: scope.referral_code }),
    new_value: JSON.stringify({ referral_code: upper }),
  });

  const changedAt = new Date();
  const nextAllowedAt = new Date(changedAt.getTime() + freqDays * 24 * 60 * 60 * 1000);

  return {
    referral_code: upper,
    share_link: `${env.CORS_ORIGIN.split(',')[0]?.trim() || 'http://localhost:3000'}?ref=${encodeURIComponent(upper)}`,
    changed_at: changedAt.toISOString(),
    next_change_allowed_at: nextAllowedAt.toISOString(),
    message: 'Referral code updated.',
  };
}

export async function resendPartnerVerificationOtp(
  scope: PartnerScope,
  type: 'email' | 'mobile',
) {
  if (!scope.email) {
    throw new BadRequestError('No email address on file.');
  }

  await enforceOtpRateLimit(scope.id, `resend_${type}`);

  const code = generateSixDigitOtp();
  await db('otp_verifications').insert({
    entity_type: 'partner',
    entity_id: scope.id,
    identifier: scope.email.toLowerCase(),
    otp_hash: hashToken(code),
    purpose: `resend_${type}`,
    attempts: 0,
    expires_at: new Date(Date.now() + OTP_EXPIRY_MS),
  });

  await emailService.queueEmail({
    to: scope.email,
    ...emailTemplates.emailChangeOtp({
      name: scope.name,
      code,
      expiresMinutes: 10,
    }),
  });

  return {
    message: `Verification OTP sent to ${scope.email}`,
    expires_in_seconds: 600,
  };
}
