import type { Knex } from 'knex';
import { db } from '../../core/database/index.js';
import type { OtpFormMetadata } from './customer-enquiry.types.js';

export interface OtpVerificationRecord {
  id: string | number;
  entity_type: string;
  entity_id: string | number | null;
  identifier: string;
  otp_hash: string;
  purpose: string;
  attempts: number;
  expires_at: string | Date;
  verified_at: string | Date | null;
  last_sent_at: string | Date | null;
  token: string | null;
  metadata: OtpFormMetadata | null;
}

export async function findPublishedProjectForEnquiry(projectId: number) {
  const row = await db('projects as p')
    .where('p.id', projectId)
    .where('p.status', 'published')
    .whereNull('p.deleted_at')
    .select('p.id', 'p.name', 'p.city_id', 'p.project_code')
    .first();

  if (!row) return null;
  return {
    id: Number(row.id),
    name: String(row.name),
    city_id: Number(row.city_id),
    project_code: String(row.project_code),
  };
}

export async function insertOtpRecord(params: {
  token: string;
  identifier: string;
  otpHash: string;
  purpose: string;
  expiresAt: Date;
  metadata: OtpFormMetadata;
}): Promise<void> {
  await db('otp_verifications').insert({
    entity_type: 'customer',
    entity_id: null,
    identifier: params.identifier,
    otp_hash: params.otpHash,
    purpose: params.purpose,
    attempts: 0,
    expires_at: params.expiresAt,
    last_sent_at: db.fn.now(),
    token: params.token,
    metadata: JSON.stringify(params.metadata),
  });
}

export async function findOtpByToken(
  token: string,
  purpose: string,
): Promise<OtpVerificationRecord | null> {
  const row = await db('otp_verifications')
    .where({ token, purpose })
    .first();

  return (row as OtpVerificationRecord | undefined) ?? null;
}

export async function incrementOtpAttempts(id: string | number): Promise<void> {
  await db('otp_verifications').where({ id }).increment('attempts', 1);
}

export async function updateOtpForResend(params: {
  id: string | number;
  otpHash: string;
  expiresAt: Date;
}): Promise<void> {
  await db('otp_verifications').where({ id: params.id }).update({
    otp_hash: params.otpHash,
    attempts: 0,
    expires_at: params.expiresAt,
    last_sent_at: db.fn.now(),
  });
}

export async function markOtpVerified(
  trx: Knex.Transaction,
  params: { id: string | number; customerId: number; metadata: OtpFormMetadata },
): Promise<void> {
  await trx('otp_verifications').where({ id: params.id }).update({
    verified_at: trx.fn.now(),
    entity_id: params.customerId,
    metadata: JSON.stringify(params.metadata),
  });
}

export async function validatePartnerReferral(
  trx: Knex.Transaction,
  referralCode: string,
  cityId: number,
): Promise<{ id: number; name: string; referral_code: string } | null> {
  const row = await trx('partners as p')
    .join('partner_city_mappings as pcm', function () {
      this.on('pcm.partner_id', '=', 'p.id')
        .andOn('pcm.city_id', '=', trx.raw('?', [cityId]))
        .andOn(trx.raw('pcm.status = ?', ['active']));
    })
    .whereRaw('UPPER(p.referral_code) = ?', [referralCode.toUpperCase()])
    .where('p.status', 'approved')
    .whereNull('p.deleted_at')
    .select('p.id', 'p.name', 'p.referral_code')
    .first();

  if (!row) return null;
  return {
    id: Number(row.id),
    name: String(row.name),
    referral_code: String(row.referral_code),
  };
}

export async function findCustomerByEmailOrMobile(
  trx: Knex.Transaction,
  email: string,
  mobile: string,
): Promise<{ id: number; customer_code: string; email: string | null } | null> {
  const byEmail = await trx('customers')
    .whereRaw('LOWER(email) = ?', [email.toLowerCase()])
    .whereNull('deleted_at')
    .select('id', 'customer_code', 'email')
    .first();

  if (byEmail) {
    return {
      id: Number(byEmail.id),
      customer_code: String(byEmail.customer_code),
      email: byEmail.email ? String(byEmail.email) : null,
    };
  }

  const byMobile = await trx('customers')
    .where({ mobile })
    .whereNull('deleted_at')
    .select('id', 'customer_code', 'email')
    .first();

  if (byMobile) {
    return {
      id: Number(byMobile.id),
      customer_code: String(byMobile.customer_code),
      email: byMobile.email ? String(byMobile.email) : null,
    };
  }

  return null;
}

export async function generateNextCustomerCode(trx: Knex.Transaction): Promise<string> {
  const maxRow = await trx('customers').max('id as max_id').first();
  const nextNum = Number(maxRow?.max_id ?? 0) + 1;
  return `CUST${String(nextNum).padStart(4, '0')}`;
}

export async function generateNextLeadCode(trx: Knex.Transaction): Promise<string> {
  const maxRow = await trx('leads').max('id as max_id').first();
  const nextNum = Number(maxRow?.max_id ?? 0) + 1;
  return `LEAD${String(nextNum).padStart(4, '0')}`;
}

export async function generateNextSiteVisitCode(trx: Knex.Transaction): Promise<string> {
  const maxRow = await trx('site_visits').max('id as max_id').first();
  const nextNum = Number(maxRow?.max_id ?? 0) + 1;
  const year = new Date().getFullYear();
  return `SV-${year}-${String(nextNum).padStart(4, '0')}`;
}

export async function findExistingLeadForProject(
  trx: Knex.Transaction,
  customerId: number,
  projectId: number,
): Promise<{ id: number; lead_code: string } | null> {
  const row = await trx('leads')
    .where({ customer_id: customerId, project_id: projectId })
    .whereNull('deleted_at')
    .select('id', 'lead_code')
    .orderBy('id', 'asc')
    .first();

  if (!row) return null;
  return {
    id: Number(row.id),
    lead_code: String(row.lead_code),
  };
}

export async function findCallCenterAssignee(
  trx: Knex.Transaction,
  cityId: number,
): Promise<number | null> {
  // Prefer an active call-center/sales user mapped to the city with the fewest open leads.
  const user = await trx('users as u')
    .leftJoin('roles as r', 'r.id', 'u.role_id')
    .leftJoin('leads as l', function () {
      this.on('l.current_assigned_to', '=', 'u.id')
        .andOnIn('l.status', ['new', 'contacted', 'followup'])
        .andOnNull('l.deleted_at');
    })
    .where('u.status', 'active')
    .whereNull('u.deleted_at')
    .where('u.city_id', cityId)
    .whereRaw("LOWER(COALESCE(r.name, '')) ~ ?", ['(call.?center|tele|crm|sales)'])
    .groupBy('u.id')
    .orderByRaw('COUNT(l.id) ASC')
    .orderBy('u.id', 'asc')
    .select('u.id')
    .first();

  return user?.id ? Number(user.id) : null;
}

export async function findCityAdminUserIds(
  trx: Knex.Transaction,
  cityId: number,
): Promise<number[]> {
  const rows = await trx('users as u')
    .leftJoin('roles as r', 'r.id', 'u.role_id')
    .where('u.status', 'active')
    .whereNull('u.deleted_at')
    .where((qb) => {
      qb.where('u.city_id', cityId).orWhereRaw("LOWER(COALESCE(r.name, '')) LIKE '%super%'");
    })
    .whereRaw("LOWER(COALESCE(r.name, '')) ~ ?", ['(city.?admin|super.?admin)'])
    .select('u.id');

  return rows.map((r: Record<string, unknown>) => Number(r.id));
}

export async function insertCustomerNotifications(
  trx: Knex.Transaction,
  params: {
    userIds: number[];
    type: string;
    title: string;
    message: string;
    referenceType: string;
    referenceId: number;
    data?: Record<string, unknown>;
  },
): Promise<void> {
  if (params.userIds.length === 0) return;
  const rows = Array.from(new Set(params.userIds)).map((uid) => ({
    user_id: uid,
    recipient_type: 'user',
    recipient_id: uid,
    channel: 'in_app',
    type: params.type,
    title: params.title,
    message: params.message,
    reference_type: params.referenceType,
    reference_id: params.referenceId,
    data: JSON.stringify(params.data ?? {}),
  }));
  await trx('notifications').insert(rows);
}

export async function createCustomerSession(
  trx: Knex.Transaction,
  params: {
    customerId: number;
    tokenHash: string;
    ipAddress: string;
    userAgent: string | null;
    expiresAt: Date;
  },
): Promise<void> {
  await trx('customer_sessions').insert({
    customer_id: params.customerId,
    token_hash: params.tokenHash,
    ip_address: params.ipAddress,
    user_agent: params.userAgent,
    expires_at: params.expiresAt,
  });
}
