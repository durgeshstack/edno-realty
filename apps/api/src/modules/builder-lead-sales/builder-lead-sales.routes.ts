import { z } from 'zod';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { db, withTransaction } from '../../core/database/index.js';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../core/errors/index.js';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';

const idParamSchema = z.object({ id: z.coerce.number().int().positive() });

const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(120).optional(),
  status: z.enum(['pending', 'partial', 'received', 'credited', 'disputed']).optional(),
  project_id: z.coerce.number().int().positive().optional(),
  builder_id: z.coerce.number().int().positive().optional(),
});

const receivePaymentSchema = z.object({
  received_amount: z.coerce.number().positive('Received amount must be greater than 0'),
  tds_deducted: z.coerce.number().min(0).default(0),
  received_date: z.string().trim().min(8).max(32),
  payment_mode: z.enum(['neft', 'rtgs', 'imps', 'upi', 'cheque', 'bank_transfer', 'cash']).default('bank_transfer'),
  payment_reference: z.string().trim().min(2).max(120),
  notes: z.string().trim().max(2000).optional(),
});

const reasonSchema = z.object({
  reason: z.string().trim().min(5, 'Please provide a clear reason (at least 5 characters)').max(2000),
});

function toNum(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

function toIso(v: unknown): string | null {
  if (!v) return null;
  if (v instanceof Date) return v.toISOString();
  return String(v);
}

function getActorId(request: FastifyRequest): number | null {
  return request.authUser ? Number(request.authUser.sub) || null : null;
}

async function resolveBuilderId(request: FastifyRequest): Promise<number | null> {
  if (request.authUser?.role !== 'builder') return null;
  const builderId = Number(request.authUser.sub);
  if (!Number.isFinite(builderId) || builderId <= 0) {
    throw new ForbiddenError('Valid builder identity required');
  }
  return builderId;
}

export async function builderLeadSalesRoutes(app: FastifyInstance): Promise<void> {
  const readHandlers = [authenticate, requireRoles('super_admin', 'accountant', 'builder')];
  const financeHandlers = [authenticate, requireRoles('super_admin', 'accountant')];
  const builderHandlers = [authenticate, requireRoles('builder')];

  app.get('/', { preHandler: readHandlers }, async (request: FastifyRequest, reply: FastifyReply) => {
    const query = parseOrThrow(listQuerySchema, request.query ?? {});
    const scopedBuilderId = await resolveBuilderId(request);
    const effectiveBuilderId = scopedBuilderId ?? query.builder_id ?? null;

    const applyFilters = (qb: ReturnType<typeof db>) => {
      if (effectiveBuilderId !== null) {
        qb.where('bls.builder_id', effectiveBuilderId);
      }
      if (query.project_id) {
        qb.where('bls.project_id', query.project_id);
      }
      if (query.status) {
        qb.where('bls.status', query.status);
      }
      if (query.search) {
        const pattern = `%${query.search}%`;
        qb.where((sub) => {
          sub
            .whereILike('l.lead_code', pattern)
            .orWhereILike('c.first_name', pattern)
            .orWhereILike('c.last_name', pattern)
            .orWhereILike('c.mobile', pattern)
            .orWhereILike('p.name', pattern)
            .orWhereILike('b.name', pattern);
        });
      }
    };

    const baseQuery = () =>
      db('builder_lead_sales as bls')
        .join('leads as l', 'l.id', 'bls.lead_id')
        .leftJoin('customers as c', 'c.id', 'l.customer_id')
        .join('projects as p', 'p.id', 'bls.project_id')
        .join('builders as b', 'b.id', 'bls.builder_id')
        .leftJoin('users as u', 'u.id', 'bls.delivered_by')
        .where((qb) => applyFilters(qb));

    const [countRow, summaryRow, rows] = await Promise.all([
      baseQuery().count<{ cnt: string }[]>('bls.id as cnt').first(),
      db('builder_lead_sales as bls')
        .modify((qb) => {
          if (effectiveBuilderId !== null) qb.where('bls.builder_id', effectiveBuilderId);
          if (query.project_id) qb.where('bls.project_id', query.project_id);
        })
        .select(
          db.raw('COUNT(*)::int AS total_delivered'),
          db.raw(
            "COALESCE(SUM(CASE WHEN bls.status != 'credited' THEN bls.unit_price_snapshot ELSE 0 END), 0) AS total_billed",
          ),
          db.raw('COALESCE(SUM(bls.received_amount + bls.tds_deducted), 0) AS total_received'),
          db.raw(
            "COALESCE(SUM(CASE WHEN bls.status IN ('pending', 'partial', 'disputed') THEN GREATEST(bls.unit_price_snapshot - bls.received_amount - bls.tds_deducted, 0) ELSE 0 END), 0) AS outstanding",
          ),
          db.raw("COUNT(*) FILTER (WHERE bls.status = 'disputed')::int AS disputed_count"),
        )
        .first(),
      baseQuery()
        .select(
          'bls.*',
          'l.lead_code',
          'l.status as lead_status',
          'l.notes as lead_notes',
          'c.first_name as customer_first_name',
          'c.last_name as customer_last_name',
          'c.mobile as customer_mobile',
          'p.name as project_name',
          'p.project_code',
          'b.name as builder_name',
          'b.builder_code',
          'u.first_name as delivered_by_first_name',
          'u.last_name as delivered_by_last_name',
        )
        .orderBy('bls.delivered_at', 'desc')
        .orderBy('bls.id', 'desc')
        .limit(query.limit)
        .offset((query.page - 1) * query.limit),
    ]);

    const total = Number(countRow?.cnt ?? 0);
    const items = rows.map((r) => ({
      id: toNum(r.id),
      builder_id: toNum(r.builder_id),
      builder_name: String(r.builder_name ?? ''),
      builder_code: String(r.builder_code ?? ''),
      project_id: toNum(r.project_id),
      project_name: String(r.project_name ?? ''),
      project_code: String(r.project_code ?? ''),
      lead_id: toNum(r.lead_id),
      lead_code: String(r.lead_code ?? ''),
      lead_status: String(r.lead_status ?? ''),
      lead_notes: r.lead_notes ? String(r.lead_notes) : null,
      customer_name:
        `${String(r.customer_first_name ?? '')} ${String(r.customer_last_name ?? '')}`.trim() || 'Customer',
      customer_mobile: r.customer_mobile ? String(r.customer_mobile) : '',
      unit_price_snapshot: round2(toNum(r.unit_price_snapshot)),
      status: String(r.status),
      received_amount: round2(toNum(r.received_amount)),
      tds_deducted: round2(toNum(r.tds_deducted)),
      balance_amount:
        r.status === 'credited'
          ? 0
          : round2(Math.max(toNum(r.unit_price_snapshot) - toNum(r.received_amount) - toNum(r.tds_deducted), 0)),
      received_date: r.received_date ? String(r.received_date).slice(0, 10) : null,
      payment_mode: r.payment_mode ? String(r.payment_mode) : null,
      payment_reference: r.payment_reference ? String(r.payment_reference) : null,
      delivered_by: r.delivered_by ? toNum(r.delivered_by) : null,
      delivered_by_name:
        `${String(r.delivered_by_first_name ?? '')} ${String(r.delivered_by_last_name ?? '')}`.trim() || null,
      delivered_at: toIso(r.delivered_at),
      notes: r.notes ? String(r.notes) : null,
      created_at: toIso(r.created_at),
      updated_at: toIso(r.updated_at),
    }));

    return sendSuccess(
      reply,
      {
        items,
        pagination: {
          page: query.page,
          limit: query.limit,
          total,
          total_pages: Math.max(1, Math.ceil(total / query.limit)),
        },
        summary: {
          total_delivered: toNum(summaryRow?.total_delivered),
          total_billed: round2(toNum(summaryRow?.total_billed)),
          total_received: round2(toNum(summaryRow?.total_received)),
          outstanding: round2(toNum(summaryRow?.outstanding)),
          disputed_count: toNum(summaryRow?.disputed_count),
        },
      },
      'Builder lead sales retrieved',
    );
  });

  app.post(
    '/:id/receive',
    { preHandler: financeHandlers },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const { id } = parseOrThrow(idParamSchema, request.params);
      const input = parseOrThrow(receivePaymentSchema, request.body ?? {});
      const actorId = getActorId(request);
      const actorRole = request.authUser?.role ?? 'accountant';
      const actorEmail = request.authUser?.email ?? actorRole;

      const updated = await withTransaction(async (trx) => {
        const row = await trx('builder_lead_sales').where({ id }).forUpdate().first();
        if (!row) throw new NotFoundError('Lead sale charge not found');
        if (row.status === 'credited') {
          throw new ConflictError('Cannot record payment on a credited lead charge');
        }
        if (row.status === 'received') {
          throw new ConflictError('This lead charge is already fully received');
        }

        const unitPrice = toNum(row.unit_price_snapshot);
        const newReceived = round2(toNum(row.received_amount) + input.received_amount);
        const newTds = round2(toNum(row.tds_deducted) + input.tds_deducted);
        const totalSettled = round2(newReceived + newTds);

        if (totalSettled > round2(unitPrice + 0.01)) {
          throw new ValidationError(
            `Total received + TDS (₹${totalSettled}) cannot exceed billed amount (₹${unitPrice})`,
          );
        }

        const newStatus = totalSettled >= round2(unitPrice) ? 'received' : 'partial';
        const mergedNotes = [row.notes, input.notes ? `Payment: ${input.notes}` : null]
          .filter(Boolean)
          .join(' | ');

        const [saved] = await trx('builder_lead_sales')
          .where({ id })
          .update({
            received_amount: newReceived,
            tds_deducted: newTds,
            received_date: input.received_date,
            payment_mode: input.payment_mode,
            payment_reference: input.payment_reference,
            status: newStatus,
            notes: mergedNotes || null,
            updated_at: trx.fn.now(),
          })
          .returning('*');

        await trx('audit_logs').insert({
          user_type: 'user',
          user_id: actorId,
          entity_type: 'builder_lead_sale',
          entity_id: id,
          action: 'receive_payment',
          old_value: JSON.stringify({
            status: row.status,
            received_amount: toNum(row.received_amount),
            tds_deducted: toNum(row.tds_deducted),
          }),
          new_value: JSON.stringify({
            status: newStatus,
            received_amount: newReceived,
            tds_deducted: newTds,
            payment_mode: input.payment_mode,
            payment_reference: input.payment_reference,
            summary: `${actorEmail} (${actorRole}) recorded ₹${input.received_amount} (TDS ₹${input.tds_deducted}) via ${input.payment_mode} ref ${input.payment_reference}`,
          }),
          ip_address: request.ip,
          user_agent: request.headers['user-agent'] ?? null,
        });

        return saved;
      });

      return sendSuccess(reply, updated, 'Lead sale payment recorded');
    },
  );

  app.post(
    '/:id/credit',
    { preHandler: financeHandlers },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const { id } = parseOrThrow(idParamSchema, request.params);
      const { reason } = parseOrThrow(reasonSchema, request.body ?? {});
      const actorId = getActorId(request);
      const actorRole = request.authUser?.role ?? 'accountant';
      const actorEmail = request.authUser?.email ?? actorRole;

      const updated = await withTransaction(async (trx) => {
        const row = await trx('builder_lead_sales').where({ id }).forUpdate().first();
        if (!row) throw new NotFoundError('Lead sale charge not found');
        if (row.status === 'credited') {
          throw new ConflictError('Lead charge is already credited');
        }
        if (row.status === 'received') {
          throw new ConflictError('Cannot credit a fully received lead charge');
        }

        const mergedNotes = [row.notes, `Credited: ${reason}`].filter(Boolean).join(' | ');
        const [saved] = await trx('builder_lead_sales')
          .where({ id })
          .update({
            status: 'credited',
            notes: mergedNotes,
            updated_at: trx.fn.now(),
          })
          .returning('*');

        await trx('audit_logs').insert({
          user_type: 'user',
          user_id: actorId,
          entity_type: 'builder_lead_sale',
          entity_id: id,
          action: 'credit',
          old_value: JSON.stringify({ status: row.status }),
          new_value: JSON.stringify({
            status: 'credited',
            reason,
            summary: `${actorEmail} (${actorRole}) credited lead charge #${id}: ${reason}`,
          }),
          ip_address: request.ip,
          user_agent: request.headers['user-agent'] ?? null,
        });

        return saved;
      });

      return sendSuccess(reply, updated, 'Lead charge credited');
    },
  );

  app.post(
    '/:id/dispute',
    { preHandler: builderHandlers },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const { id } = parseOrThrow(idParamSchema, request.params);
      const { reason } = parseOrThrow(reasonSchema, request.body ?? {});
      const builderId = await resolveBuilderId(request);
      if (!builderId) throw new ForbiddenError('Builder identity required');

      const updated = await withTransaction(async (trx) => {
        const row = await trx('builder_lead_sales as bls')
          .join('leads as l', 'l.id', 'bls.lead_id')
          .join('projects as p', 'p.id', 'bls.project_id')
          .where('bls.id', id)
          .select('bls.*', 'l.lead_code', 'p.name as project_name')
          .forUpdate()
          .first();
        if (!row) throw new NotFoundError('Lead charge not found');
        if (Number(row.builder_id) !== builderId) {
          throw new ForbiddenError('Cannot dispute a lead charge belonging to another builder');
        }
        if (row.status !== 'pending') {
          throw new ConflictError('Only pending lead charges can be flagged as invalid/disputed');
        }

        const mergedNotes = [row.notes, `Builder Dispute: ${reason}`].filter(Boolean).join(' | ');
        const [saved] = await trx('builder_lead_sales')
          .where({ id })
          .update({
            status: 'disputed',
            notes: mergedNotes,
            updated_at: trx.fn.now(),
          })
          .returning('*');

        await trx('audit_logs').insert({
          user_type: 'builder',
          user_id: builderId,
          entity_type: 'builder_lead_sale',
          entity_id: id,
          action: 'dispute',
          old_value: JSON.stringify({ status: 'pending' }),
          new_value: JSON.stringify({
            status: 'disputed',
            reason,
            lead_code: String(row.lead_code),
            project_name: String(row.project_name),
            summary: `Builder flagged lead charge ${String(row.lead_code)} (${String(row.project_name)}) as invalid: ${reason}`,
          }),
          ip_address: request.ip,
          user_agent: request.headers['user-agent'] ?? null,
        });

        return { saved, lead_code: String(row.lead_code), project_name: String(row.project_name) };
      });

      // Notify Super Admins & Accountants asynchronously (best-effort)
      void (async () => {
        try {
          const recipients = await db('users')
            .whereIn('role_slug', ['super_admin', 'accountant'])
            .where('status', 'active')
            .whereNull('deleted_at')
            .select('id');
          if (recipients.length > 0) {
            await db('notifications').insert(
              recipients.map((r) => ({
                user_id: Number(r.id),
                recipient_type: 'user',
                recipient_id: Number(r.id),
                channel: 'in_app',
                type: 'builder_lead_sale_disputed',
                title: 'Lead Charge Disputed by Builder',
                message: `Lead ${updated.lead_code} (${updated.project_name}) was flagged as invalid: ${reason}`,
                reference_type: 'builder_lead_sale',
                reference_id: id,
                data: JSON.stringify({
                  lead_code: updated.lead_code,
                  project_name: updated.project_name,
                  reason,
                  action_url: '/super-admin/finance/lead-sales',
                }),
              })),
            );
          }
        } catch {
          // Do not fail dispute request on notification error
        }
      })();

      return sendSuccess(reply, updated.saved, 'Lead charge flagged for review');
    },
  );
}
