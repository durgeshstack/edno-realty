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
import { db, withTransaction } from '../../core/database/index.js';
import { emailService, emailTemplates, getAppBaseUrl } from '../../core/email/index.js';
import { ConflictError, NotFoundError, ValidationError } from '../../core/errors/index.js';
import { logger } from '../../core/logger/index.js';
import { cacheInvalidatePattern } from '../../core/redis/index.js';
import { hashPassword } from '../../core/security/index.js';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { sendCreated, sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';

const idParamSchema = z.object({ id: z.coerce.number().int().positive() });
const partnerCityParamSchema = z.object({
  id: z.coerce.number().int().positive(),
  cityId: z.coerce.number().int().positive(),
});

const directCreatePartnerSchema = z.object({
  category: z.enum(['professional', 'individual']),
  name: z.string().trim().min(2).max(200),
  email: z.string().trim().email().max(255),
  mobile: indianMobileSchema,
  business_name: z.string().trim().max(255).optional().default(''),
  gstin: optionalIndianGstinSchema,
  business_address: z.string().trim().max(500).optional().default(''),
  rera_agent_number: z.string().trim().max(100).optional().default(''),
  pan: indianPanSchema,
  bank_account_name: z.string().trim().min(2).max(200),
  bank_account_number: bankAccountNumberSchema,
  bank_ifsc: indianIfscSchema,
  bank_name: z.string().trim().min(2).max(150),
  city_ids: z.array(z.coerce.number().int().positive()).optional().default([]),
});

const updatePartnerSchema = z.object({
  name: z.string().trim().min(2).max(200),
  email: z.string().trim().email().max(255),
  mobile: indianMobileSchema,
  business_name: z.string().trim().max(255).optional().default(''),
  business_address: z.string().trim().max(500).optional().default(''),
});

const approveRequestSchema = z.object({
  city_ids: z.array(z.coerce.number().int().positive()).optional().default([]),
  notes: z.string().trim().max(1000).optional().default(''),
});

const rejectRequestSchema = z.object({
  reason: z.string().trim().min(3).max(1000),
});

const statusSchema = z.object({
  status: z.enum(['active', 'suspended', 'deactivated']),
});

const addCitiesSchema = z.object({
  city_ids: z.array(z.coerce.number().int().positive()).min(1),
});

function getActorId(request: FastifyRequest): number | null {
  return request.authUser ? Number(request.authUser.sub) || null : null;
}

function toIso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  return value ? String(value) : new Date().toISOString();
}

function generateReferralCode(base: string, id: number): string {
  const prefix = base.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 5) || 'PART';
  return `${prefix}${String(id).padStart(3, '0')}`;
}

async function invalidateDashboard(): Promise<void> {
  try {
    await Promise.all([
      cacheInvalidatePattern('dashboard:super_admin:*'),
      cacheInvalidatePattern('dashboard:city_admin:*'),
    ]);
  } catch (err) {
    logger.warn({ err }, 'Failed to invalidate dashboard cache after partner change');
  }
}

async function listPartnersPayload() {
  const [partnerRows, requestRows, mappings, leadCounts, bookingCounts, commRows, payoutCounts, sessions, auditRows] =
    await Promise.all([
      db('partners as p')
        .leftJoin('users as u', 'u.id', 'p.approved_by')
        .select(
          'p.*',
          db.raw("NULLIF(TRIM(COALESCE(u.first_name, '') || ' ' || COALESCE(u.last_name, '')), '') AS approved_by_name"),
        )
        .orderBy('p.created_at', 'desc'),
      db('partner_registration_requests').orderBy('created_at', 'desc'),
      db('partner_city_mappings as pcm')
        .join('cities as c', 'c.id', 'pcm.city_id')
        .join('states as s', 's.id', 'c.state_id')
        .select(
          'pcm.partner_id',
          'c.id',
          'c.name',
          's.code as state_code',
          'pcm.status',
          db.raw("(SELECT COUNT(*)::int FROM leads l WHERE l.source_partner_id = pcm.partner_id AND l.city_id = c.id AND l.deleted_at IS NULL) AS active_leads"),
        ),
      db('leads').whereNull('deleted_at').whereNotNull('source_partner_id').groupBy('source_partner_id').select('source_partner_id as partner_id', db.raw('COUNT(*)::int AS cnt')),
      db('bookings').whereNotNull('partner_id').groupBy('partner_id').select('partner_id', db.raw('COUNT(*)::int AS cnt')),
      db('partner_commissions')
        .groupBy('partner_id')
        .select(
          'partner_id',
          db.raw('COALESCE(SUM(total_amount), 0)::numeric AS total_comm'),
          db.raw("COALESCE(SUM(CASE WHEN status = 'paid' THEN total_amount ELSE 0 END), 0)::numeric AS paid_comm"),
        ),
      db('partner_payouts').groupBy('partner_id').select('partner_id', db.raw('COUNT(*)::int AS cnt')),
      db('partner_sessions').whereNull('revoked_at').andWhere('expires_at', '>', db.fn.now()).select('id', 'partner_id', 'user_agent', 'ip_address', 'created_at'),
      db('audit_logs as al')
        .leftJoin('users as u', 'u.id', 'al.user_id')
        .where('al.entity_type', 'partner')
        .select(
          'al.id',
          'al.entity_id',
          'al.action',
          'al.new_value',
          db.raw("NULLIF(TRIM(COALESCE(u.first_name, '') || ' ' || COALESCE(u.last_name, '')), '') AS actor_name"),
          'al.created_at',
        )
        .orderBy('al.created_at', 'desc')
        .limit(150),
    ]);

  const citiesMap = new Map<number, Array<Record<string, unknown>>>();
  for (const m of mappings) {
    const pid = Number(m.partner_id);
    const list = citiesMap.get(pid) ?? [];
    list.push({
      id: Number(m.id),
      name: String(m.name),
      state_code: String(m.state_code),
      status: m.status === 'suspended' ? 'suspended' : 'active',
      active_leads: Number(m.active_leads ?? 0),
    });
    citiesMap.set(pid, list);
  }
  const leadsMap = new Map<number, number>(leadCounts.map((r) => [Number(r.partner_id), Number(r.cnt ?? 0)]));
  const bookingsMap = new Map<number, number>(bookingCounts.map((r) => [Number(r.partner_id), Number(r.cnt ?? 0)]));
  const commMap = new Map<number, { total: number; paid: number }>(
    commRows.map((r) => [Number(r.partner_id), { total: Number(r.total_comm ?? 0), paid: Number(r.paid_comm ?? 0) }]),
  );
  const payoutsMap = new Map<number, number>(payoutCounts.map((r) => [Number(r.partner_id), Number(r.cnt ?? 0)]));
  const sessionsMap = new Map<number, Array<Record<string, unknown>>>();
  for (const s of sessions) {
    const pid = Number(s.partner_id);
    const list = sessionsMap.get(pid) ?? [];
    list.push({
      id: String(s.id),
      device: String(s.user_agent ?? 'Web Session').slice(0, 60),
      ip_address: String(s.ip_address ?? '—'),
      last_active_at: toIso(s.created_at),
    });
    sessionsMap.set(pid, list);
  }

  const partners = partnerRows.map((r) => {
    const id = Number(r.id);
    const comm = commMap.get(id) ?? { total: 0, paid: 0 };
    const statusRaw = String(r.status);
    const status = r.deleted_at
      ? 'deleted'
      : statusRaw === 'approved'
        ? 'active'
        : statusRaw === 'pending'
          ? 'pending_password_setup'
          : statusRaw;
    return {
      id,
      partner_code: String(r.partner_code),
      referral_code: String(r.referral_code ?? generateReferralCode(String(r.name), id)),
      name: String(r.name),
      email: String(r.email ?? ''),
      mobile: String(r.mobile),
      category: r.category === 'individual' ? 'individual' : 'professional',
      business_name: String(r.business_name ?? ''),
      gstin: String(r.gstin ?? ''),
      business_address: String(r.business_address ?? ''),
      rera_agent_number: String(r.rera_agent_number ?? ''),
      pan: String(r.pan ?? ''),
      bank: {
        account_name: String(r.bank_account_name ?? ''),
        account_number: String(r.bank_account_number ?? ''),
        ifsc: String(r.bank_ifsc ?? ''),
        bank_name: String(r.bank_name ?? ''),
      },
      cities: citiesMap.get(id) ?? [],
      status,
      twofa_enabled: Boolean(r.twofa_enabled),
      total_leads: leadsMap.get(id) ?? 0,
      bookings_count: bookingsMap.get(id) ?? 0,
      commission_total: comm.total,
      commission_paid: comm.paid,
      payouts_count: payoutsMap.get(id) ?? 0,
      invite_token: String(r.invite_token ?? ''),
      invite_resends: Number(r.invite_resends ?? 0),
      last_login_at: r.last_login_at ? toIso(r.last_login_at) : null,
      last_login_ip: r.last_login_ip ? String(r.last_login_ip) : null,
      approved_by: String(r.approved_by_name ?? 'Super Admin'),
      approved_at: r.approved_at ? toIso(r.approved_at) : toIso(r.created_at),
      created_at: toIso(r.created_at),
      updated_at: toIso(r.updated_at),
      deleted_at: r.deleted_at ? toIso(r.deleted_at) : null,
      active_sessions: sessionsMap.get(id) ?? [],
    };
  });

  const pendingRequests = requestRows.map((r) => ({
    id: Number(r.id),
    reference_code: String(r.reference_code ?? `REQ-${String(r.id).padStart(4, '0')}`),
    name: String(r.name),
    email: String(r.email ?? ''),
    email_verified: Boolean(r.otp_verified_at),
    mobile: String(r.mobile),
    category: r.category === 'individual' ? 'individual' : 'professional',
    business_name: String(r.business_name ?? ''),
    gstin: String(r.gstin ?? ''),
    business_address: String(r.business_address ?? ''),
    rera_agent_number: String(r.rera_agent_number ?? ''),
    pan: String(r.pan ?? ''),
    kyc_docs: Array.isArray(r.kyc_documents) ? r.kyc_documents : [],
    bank: {
      account_name: String(r.bank_account_name ?? ''),
      account_number: String(r.bank_account_number ?? ''),
      ifsc: String(r.bank_ifsc ?? ''),
      bank_name: String(r.bank_name ?? ''),
    },
    city_preferences: Array.isArray(r.city_preferences) ? r.city_preferences.map(Number) : [],
    internal_notes: String(r.internal_notes ?? ''),
    status: String(r.status) as 'pending' | 'approved' | 'rejected',
    rejection_reason: r.rejection_reason ? String(r.rejection_reason) : undefined,
    submitted_at: toIso(r.created_at),
  }));

  const auditLogs = auditRows.map((a) => {
    const val = typeof a.new_value === 'string' ? (JSON.parse(a.new_value) as Record<string, unknown>) : a.new_value;
    return {
      id: String(a.id),
      partner_id: Number(a.entity_id),
      action: String(a.action),
      summary: typeof val?.summary === 'string' ? val.summary : `Partner ${a.action}`,
      actor: String(a.actor_name ?? 'Super Admin'),
      timestamp: toIso(a.created_at),
    };
  });

  return { partners, pending_requests: pendingRequests, audit_logs: auditLogs };
}

export async function partnersRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('super_admin')];

  app.get('/', { preHandler }, async (_req, reply) => {
    return sendSuccess(reply, await listPartnersPayload(), 'Partners retrieved');
  });

  app.post('/', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const input = parseOrThrow(directCreatePartnerSchema, request.body);
    const actorId = getActorId(request);
    const cleanEmail = input.email.toLowerCase();

    const created = await withTransaction(async (trx) => {
      const dup = await trx('partners')
        .whereNull('deleted_at')
        .andWhere((qb) => qb.whereRaw('LOWER(email) = ?', [cleanEmail]).orWhere({ mobile: input.mobile }))
        .first();
      if (dup) throw new ConflictError('A partner with this email or mobile already exists');

      const maxRow = await trx('partners').max('id as max_id').first();
      const nextNum = Number(maxRow?.max_id ?? 0) + 1;
      const partnerCode = `PART${String(nextNum).padStart(4, '0')}`;
      const referralCode = generateReferralCode(input.business_name || input.name, nextNum);
      const tempPassHash = await hashPassword(crypto.randomBytes(24).toString('hex'));
      const inviteToken = crypto.randomBytes(24).toString('hex');

      const [inserted] = await trx('partners')
        .insert({
          partner_code: partnerCode,
          referral_code: referralCode,
          name: input.name,
          category: input.category,
          pan: input.pan.toUpperCase(),
          pan_verified: true,
          kyc_status: 'verified',
          bank_account_name: input.bank_account_name,
          bank_account_number: input.bank_account_number,
          bank_ifsc: input.bank_ifsc.toUpperCase(),
          bank_name: input.bank_name,
          bank_verified: false,
          email: cleanEmail,
          mobile: input.mobile,
          email_verified: false,
          mobile_verified: false,
          password_hash: tempPassHash,
          business_name: input.business_name || null,
          gstin: input.gstin || null,
          business_address: input.business_address || null,
          rera_agent_number: input.rera_agent_number || null,
          status: 'approved',
          approved_by: actorId,
          approved_at: trx.fn.now(),
          invite_token: inviteToken,
        })
        .returning<{ id: number }[]>('id');

      const partnerId = Number(inserted?.id);
      for (const cid of Array.from(new Set(input.city_ids))) {
        const city = await trx('cities').where({ id: cid }).whereNull('deleted_at').first();
        if (!city) throw new ValidationError(`City ID ${cid} does not exist`);
        await trx('partner_city_mappings')
          .insert({ partner_id: partnerId, city_id: cid, status: 'active', created_by: actorId })
          .onConflict(['partner_id', 'city_id'])
          .ignore();
      }

      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'partner',
        entity_id: partnerId,
        action: 'create',
        old_value: null,
        new_value: JSON.stringify({ partner_code: partnerCode, summary: `Created partner "${input.name}" (${partnerCode})` }),
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });

      return { partnerId, partnerCode, referralCode, inviteToken };
    });

    const appUrl = getAppBaseUrl();
    await emailService.queueEmailSafe({
      to: cleanEmail,
      ...emailTemplates.partnerApproved({
        name: input.name,
        partnerCode: created.partnerCode,
        referralCode: created.referralCode,
        setupUrl: `${appUrl}/partner-setup/${created.inviteToken}`,
        loginUrl: `${appUrl}/login`,
      }),
      metadata: { partnerId: created.partnerId, partnerCode: created.partnerCode },
    });

    await invalidateDashboard();
    const payload = await listPartnersPayload();
    return sendCreated(reply, payload.partners.find((p) => p.id === created.partnerId), 'Partner created');
  });

  app.post('/requests/:id/approve', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const input = parseOrThrow(approveRequestSchema, request.body);
    const actorId = getActorId(request);

    const approved = await withTransaction(async (trx) => {
      const reqRow = await trx('partner_registration_requests').where({ id, status: 'pending' }).first();
      if (!reqRow) throw new NotFoundError('Pending partner request not found');

      const maxRow = await trx('partners').max('id as max_id').first();
      const nextNum = Number(maxRow?.max_id ?? 0) + 1;
      const partnerCode = `PART${String(nextNum).padStart(4, '0')}`;
      const referralCode = generateReferralCode(String(reqRow.business_name || reqRow.name), nextNum);
      const tempPassHash = await hashPassword(crypto.randomBytes(24).toString('hex'));
      const inviteToken = crypto.randomBytes(24).toString('hex');

      const [inserted] = await trx('partners')
        .insert({
          partner_code: partnerCode,
          referral_code: referralCode,
          name: reqRow.name,
          category: reqRow.category,
          pan: reqRow.pan,
          pan_verified: true,
          kyc_documents:
            reqRow.kyc_documents == null
              ? '[]'
              : typeof reqRow.kyc_documents === 'string'
                ? reqRow.kyc_documents
                : JSON.stringify(reqRow.kyc_documents),
          kyc_status: 'verified',
          bank_account_name: reqRow.bank_account_name,
          bank_account_number: reqRow.bank_account_number,
          bank_ifsc: reqRow.bank_ifsc,
          bank_name: reqRow.bank_name,
          email: reqRow.email,
          mobile: reqRow.mobile,
          email_verified: Boolean(reqRow.otp_verified_at),
          mobile_verified: Boolean(reqRow.otp_verified_at),
          password_hash: tempPassHash,
          business_name: reqRow.business_name,
          gstin: reqRow.gstin,
          business_address: reqRow.business_address,
          rera_agent_number: reqRow.rera_agent_number,
          status: 'approved',
          approved_by: actorId,
          approved_at: trx.fn.now(),
          invite_token: inviteToken,
        })
        .returning<{ id: number }[]>('id');

      const partnerId = Number(inserted?.id);
      for (const cid of Array.from(new Set(input.city_ids))) {
        await trx('partner_city_mappings')
          .insert({ partner_id: partnerId, city_id: cid, status: 'active', created_by: actorId })
          .onConflict(['partner_id', 'city_id'])
          .ignore();
      }
      await trx('partner_registration_requests').where({ id }).update({
        status: 'approved',
        internal_notes: input.notes || reqRow.internal_notes,
        reviewed_by: actorId,
        reviewed_at: trx.fn.now(),
      });
      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'partner',
        entity_id: partnerId,
        action: 'approve',
        old_value: null,
        new_value: JSON.stringify({ request_id: id, summary: `Approved partner request "${reqRow.name}"` }),
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });

      return {
        partnerId,
        partnerCode,
        referralCode,
        inviteToken,
        name: String(reqRow.name),
        email: reqRow.email ? String(reqRow.email) : null,
      };
    });

    if (approved.email) {
      const appUrl = getAppBaseUrl();
      await emailService.queueEmailSafe({
        to: approved.email,
        ...emailTemplates.partnerApproved({
          name: approved.name,
          partnerCode: approved.partnerCode,
          referralCode: approved.referralCode,
          setupUrl: `${appUrl}/partner-setup/${approved.inviteToken}`,
          loginUrl: `${appUrl}/login`,
        }),
        metadata: { partnerId: approved.partnerId, partnerCode: approved.partnerCode },
      });
    }

    await invalidateDashboard();
    const payload = await listPartnersPayload();
    return sendSuccess(reply, payload.partners.find((p) => p.id === approved.partnerId), 'Partner approved');
  });

  app.post('/requests/:id/reject', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const { reason } = parseOrThrow(rejectRequestSchema, request.body);
    const actorId = getActorId(request);

    const rejected = await withTransaction(async (trx) => {
      const reqRow = await trx('partner_registration_requests').where({ id, status: 'pending' }).first();
      if (!reqRow) throw new NotFoundError('Pending partner request not found');
      await trx('partner_registration_requests').where({ id }).update({
        status: 'rejected',
        rejection_reason: reason,
        reviewed_by: actorId,
        reviewed_at: trx.fn.now(),
      });
      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'partner',
        entity_id: id,
        action: 'reject',
        old_value: null,
        new_value: JSON.stringify({ reason, summary: `Rejected partner request "${reqRow.name}"` }),
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });
      return {
        name: String(reqRow.name),
        email: reqRow.email ? String(reqRow.email) : null,
      };
    });

    if (rejected.email) {
      await emailService.queueEmailSafe({
        to: rejected.email,
        ...emailTemplates.partnerRejected({ name: rejected.name, reason }),
        metadata: { partnerRequestId: id },
      });
    }

    await invalidateDashboard();
    return sendSuccess(reply, { id }, 'Partner request rejected');
  });

  app.patch('/:id', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const input = parseOrThrow(updatePartnerSchema, request.body);
    const actorId = getActorId(request);

    await withTransaction(async (trx) => {
      const target = await trx('partners').where({ id }).first();
      if (!target) throw new NotFoundError('Partner not found');
      await trx('partners').where({ id }).update({
        name: input.name,
        email: input.email.toLowerCase(),
        mobile: input.mobile,
        business_name: input.business_name || null,
        business_address: input.business_address || null,
        updated_at: trx.fn.now(),
      });
      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'partner',
        entity_id: id,
        action: 'update',
        old_value: JSON.stringify({ name: target.name, email: target.email }),
        new_value: JSON.stringify({ summary: `Updated partner "${input.name}"` }),
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });
    });

    const payload = await listPartnersPayload();
    return sendSuccess(reply, payload.partners.find((p) => p.id === id), 'Partner updated');
  });

  app.patch('/:id/status', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const { status } = parseOrThrow(statusSchema, request.body);
    const actorId = getActorId(request);
    const dbStatus = status === 'active' ? 'approved' : status;

    await withTransaction(async (trx) => {
      const target = await trx('partners').where({ id }).first();
      if (!target) throw new NotFoundError('Partner not found');
      await trx('partners').where({ id }).update({ status: dbStatus, updated_at: trx.fn.now() });
      if (status !== 'active') {
        await trx('partner_sessions').where({ partner_id: id }).whereNull('revoked_at').update({ revoked_at: trx.fn.now() });
      }
      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'partner',
        entity_id: id,
        action: 'status_change',
        old_value: JSON.stringify({ status: target.status }),
        new_value: JSON.stringify({ status: dbStatus, summary: `Status changed to ${status}` }),
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });
    });

    await invalidateDashboard();
    const payload = await listPartnersPayload();
    return sendSuccess(reply, payload.partners.find((p) => p.id === id), 'Partner status updated');
  });

  app.post('/:id/cities', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const { city_ids } = parseOrThrow(addCitiesSchema, request.body);
    const actorId = getActorId(request);

    await withTransaction(async (trx) => {
      for (const cid of Array.from(new Set(city_ids))) {
        await trx('partner_city_mappings')
          .insert({ partner_id: id, city_id: cid, status: 'active', created_by: actorId })
          .onConflict(['partner_id', 'city_id'])
          .merge({ status: 'active', updated_at: trx.fn.now() });
      }
      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'partner',
        entity_id: id,
        action: 'city_added',
        old_value: null,
        new_value: JSON.stringify({ city_ids, summary: `Added ${city_ids.length} city mapping(s)` }),
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });
    });

    await invalidateDashboard();
    const payload = await listPartnersPayload();
    return sendSuccess(reply, payload.partners.find((p) => p.id === id), 'Cities added');
  });

  app.delete('/:id/cities/:cityId', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id, cityId } = parseOrThrow(partnerCityParamSchema, request.params);
    const actorId = getActorId(request);

    await withTransaction(async (trx) => {
      await trx('partner_city_mappings').where({ partner_id: id, city_id: cityId }).del();
      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'partner',
        entity_id: id,
        action: 'city_removed',
        old_value: JSON.stringify({ city_id: cityId }),
        new_value: JSON.stringify({ summary: `Removed city ID ${cityId}` }),
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });
    });

    await invalidateDashboard();
    const payload = await listPartnersPayload();
    return sendSuccess(reply, payload.partners.find((p) => p.id === id), 'City removed');
  });

  app.post('/:id/resend-invite', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const actorId = getActorId(request);
    const resent = await withTransaction(async (trx) => {
      const target = await trx('partners').where({ id }).first();
      if (!target) throw new NotFoundError('Partner not found');
      const inviteToken = crypto.randomBytes(24).toString('hex');
      await trx('partners').where({ id }).update({
        invite_resends: Number(target.invite_resends ?? 0) + 1,
        invite_token: inviteToken,
        updated_at: trx.fn.now(),
      });
      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'partner',
        entity_id: id,
        action: 'invite_resent',
        old_value: null,
        new_value: JSON.stringify({ summary: `Resent invite to ${target.email ?? target.mobile}` }),
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });
      return {
        name: String(target.name),
        email: target.email ? String(target.email) : null,
        partnerCode: String(target.partner_code),
        referralCode: String(target.referral_code),
        inviteToken,
      };
    });

    if (resent.email) {
      const appUrl = getAppBaseUrl();
      await emailService.queueEmailSafe({
        to: resent.email,
        ...emailTemplates.partnerApproved({
          name: resent.name,
          partnerCode: resent.partnerCode,
          referralCode: resent.referralCode,
          setupUrl: `${appUrl}/partner-setup/${resent.inviteToken}`,
          loginUrl: `${appUrl}/login`,
          isResend: true,
        }),
        metadata: { partnerId: id, isResend: true },
      });
    }

    const payload = await listPartnersPayload();
    return sendSuccess(reply, payload.partners.find((p) => p.id === id), 'Invite resent');
  });

  app.post('/:id/force-logout', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const actorId = getActorId(request);
    const count = await withTransaction(async (trx) => {
      const revoked = await trx('partner_sessions').where({ partner_id: id }).whereNull('revoked_at').update({ revoked_at: trx.fn.now() });
      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'partner',
        entity_id: id,
        action: 'force_logout',
        old_value: null,
        new_value: JSON.stringify({ sessions_revoked: revoked, summary: `Force logout (${revoked} session(s))` }),
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });
      return revoked;
    });
    return sendSuccess(reply, { sessions_revoked: count }, 'Sessions revoked');
  });

  app.delete('/:id', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const actorId = getActorId(request);

    await withTransaction(async (trx) => {
      const target = await trx('partners').where({ id }).first();
      if (!target) throw new NotFoundError('Partner not found');
      const [leadsRow, commRow, payRow] = await Promise.all([
        trx('leads').where({ source_partner_id: id }).whereNull('deleted_at').count('* as c').first(),
        trx('partner_commissions').where({ partner_id: id }).count('* as c').first(),
        trx('partner_payouts').where({ partner_id: id }).count('* as c').first(),
      ]);
      if (Number(leadsRow?.c ?? 0) > 0 || Number(commRow?.c ?? 0) > 0 || Number(payRow?.c ?? 0) > 0) {
        throw new ConflictError('Cannot delete partner with existing leads, commissions, or payouts');
      }
      await trx('partners').where({ id }).update({ deleted_at: trx.fn.now(), status: 'deactivated', updated_at: trx.fn.now() });
      await trx('partner_sessions').where({ partner_id: id }).whereNull('revoked_at').update({ revoked_at: trx.fn.now() });
      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'partner',
        entity_id: id,
        action: 'delete',
        old_value: null,
        new_value: JSON.stringify({ summary: `Soft-deleted partner "${target.name}"` }),
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });
    });

    await invalidateDashboard();
    return sendSuccess(reply, { id }, 'Partner deleted');
  });

  app.post('/:id/restore', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const actorId = getActorId(request);

    await withTransaction(async (trx) => {
      const target = await trx('partners').where({ id }).first();
      if (!target) throw new NotFoundError('Partner not found');
      await trx('partners').where({ id }).update({ deleted_at: null, status: 'approved', updated_at: trx.fn.now() });
      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'partner',
        entity_id: id,
        action: 'restore',
        old_value: null,
        new_value: JSON.stringify({ summary: `Restored partner "${target.name}"` }),
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });
    });

    await invalidateDashboard();
    const payload = await listPartnersPayload();
    return sendSuccess(reply, payload.partners.find((p) => p.id === id), 'Partner restored');
  });
}
