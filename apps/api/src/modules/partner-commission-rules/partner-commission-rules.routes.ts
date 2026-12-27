import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { db, withTransaction } from '../../core/database/index.js';
import { NotFoundError } from '../../core/errors/index.js';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { logAudit } from '../audit/audit.service.js';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';

const projectIdParamSchema = z.object({
  projectId: z.coerce.number().int().positive(),
});

const unitParamsSchema = z.object({
  projectId: z.coerce.number().int().positive(),
  unitId: z.coerce.number().int().positive(),
});

const defaultCommissionSchema = z.object({
  partner_commission_percent: z.coerce.number().min(0).max(100).nullable(),
  reason: z.string().trim().max(500).optional(),
});

const unitCommissionSchema = z.object({
  partner_commission_percent: z.coerce.number().min(0).max(100).nullable(),
  partner_commission_flat_amount: z.coerce.number().min(0).nullable(),
  reason: z.string().trim().max(500).optional(),
});

const projectsQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const unitsQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  filter: z.enum(['all', 'custom', 'default']).optional().default('all'),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

const auditQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(100).default(15),
});

function num(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function nullableNum(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

async function getActorMeta(request: FastifyRequest) {
  const userId = request.authUser?.sub ? Number(request.authUser.sub) : null;
  const role = String(request.authUser?.role ?? 'unknown');
  let name = String(request.authUser?.email ?? 'Admin');

  if (userId) {
    const u = await db('users').where({ id: userId }).select('first_name', 'last_name', 'email').first();
    if (u) {
      name = `${String(u.first_name ?? '')} ${String(u.last_name ?? '')}`.trim() || String(u.email ?? name);
    }
  }

  return {
    userId,
    role,
    name,
    ipAddress: request.ip ?? null,
    userAgent: request.headers['user-agent'] ?? null,
  };
}

export async function partnerCommissionRulesRoutes(app: FastifyInstance): Promise<void> {
  const readHandlers = [authenticate, requireRoles('super_admin', 'accountant', 'partner')];
  const writeHandlers = [authenticate, requireRoles('super_admin', 'accountant')];

  // List projects with partner default % and unit override counts (paginated & searchable)
  app.get('/', { preHandler: readHandlers }, async (req: FastifyRequest, reply: FastifyReply) => {
    const q = parseOrThrow(projectsQuerySchema, req.query ?? {});
    const isPartner = req.authUser?.role === 'partner';

    const applyFilters = (qb: ReturnType<typeof db>) => {
      qb.whereNull('p.deleted_at');
      if (isPartner) {
        qb.where('p.status', 'published');
      }
      if (q.search) {
        const term = `%${q.search}%`;
        qb.where((sub) => {
          sub
            .whereILike('p.name', term)
            .orWhereILike('p.project_code', term)
            .orWhereILike('b.name', term)
            .orWhereILike('c.name', term);
        });
      }
    };

    const countQb = db('projects as p')
      .join('builders as b', 'b.id', 'p.builder_id')
      .leftJoin('cities as c', 'c.id', 'p.city_id');
    applyFilters(countQb);
    const countRow = await countQb.count<{ count: string }[]>('p.id as count').first();
    const total = num(countRow?.count);

    const listQb = db('projects as p')
      .join('builders as b', 'b.id', 'p.builder_id')
      .leftJoin('cities as c', 'c.id', 'p.city_id');
    applyFilters(listQb);

    const rows = await listQb
      .select(
        'p.id',
        'p.project_code',
        'p.name',
        'p.builder_id',
        'b.name as builder_name',
        'b.builder_code',
        'c.name as city_name',
        'p.partner_commission_percent',
        'p.status',
        'p.updated_at',
        db.raw(
          '(SELECT COUNT(*)::int FROM units u WHERE u.project_id = p.id AND u.deleted_at IS NULL) as total_units',
        ),
        db.raw(
          '(SELECT COUNT(*)::int FROM units u WHERE u.project_id = p.id AND u.deleted_at IS NULL AND (u.partner_commission_percent IS NOT NULL OR u.partner_commission_flat_amount IS NOT NULL)) as override_units',
        ),
      )
      .orderBy('p.name', 'asc')
      .orderBy('p.id', 'asc')
      .limit(q.limit)
      .offset((q.page - 1) * q.limit);

    return sendSuccess(
      reply,
      {
        data: rows.map((r) => ({
          project_id: Number(r.id),
          project_code: String(r.project_code ?? ''),
          project_name: String(r.name ?? ''),
          builder_id: Number(r.builder_id),
          builder_name: String(r.builder_name ?? ''),
          builder_code: String(r.builder_code ?? ''),
          city_name: r.city_name ? String(r.city_name) : null,
          partner_commission_percent: nullableNum(r.partner_commission_percent),
          total_units: num(r.total_units),
          override_units: num(r.override_units),
          status: String(r.status ?? ''),
          updated_at: r.updated_at ? new Date(String(r.updated_at)).toISOString() : null,
        })),
        pagination: {
          current_page: q.page,
          per_page: q.limit,
          total,
          total_pages: Math.max(1, Math.ceil(total / q.limit)),
        },
      },
      'Partner commission rules retrieved',
    );
  });

  // Get single project header
  app.get(
    '/:projectId',
    { preHandler: readHandlers },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const { projectId } = parseOrThrow(projectIdParamSchema, req.params);
      const project = await db('projects as p')
        .join('builders as b', 'b.id', 'p.builder_id')
        .leftJoin('cities as c', 'c.id', 'p.city_id')
        .where('p.id', projectId)
        .whereNull('p.deleted_at')
        .select(
          'p.id',
          'p.project_code',
          'p.name',
          'p.builder_id',
          'b.name as builder_name',
          'b.builder_code',
          'c.name as city_name',
          'p.partner_commission_percent',
        )
        .first();

      if (!project) throw new NotFoundError('Project not found');

      return sendSuccess(
        reply,
        {
          project: {
            project_id: Number(project.id),
            project_code: String(project.project_code ?? ''),
            project_name: String(project.name ?? ''),
            builder_id: Number(project.builder_id),
            builder_name: String(project.builder_name ?? ''),
            builder_code: String(project.builder_code ?? ''),
            city_name: project.city_name ? String(project.city_name) : null,
            partner_commission_percent: nullableNum(project.partner_commission_percent),
          },
        },
        'Project partner commission rule retrieved',
      );
    },
  );

  // Paginated & searchable units list for a project
  app.get(
    '/:projectId/units',
    { preHandler: readHandlers },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const { projectId } = parseOrThrow(projectIdParamSchema, req.params);
      const q = parseOrThrow(unitsQuerySchema, req.query ?? {});

      const project = await db('projects')
        .where({ id: projectId })
        .whereNull('deleted_at')
        .select('id', 'partner_commission_percent')
        .first();
      if (!project) throw new NotFoundError('Project not found');

      const projectDefaultPct = nullableNum(project.partner_commission_percent);

      const applyFilters = (qb: ReturnType<typeof db>) => {
        qb.where({ project_id: projectId }).whereNull('deleted_at');
        if (q.filter === 'custom') {
          qb.where((sub) => {
            sub
              .whereNotNull('partner_commission_percent')
              .orWhereNotNull('partner_commission_flat_amount');
          });
        } else if (q.filter === 'default') {
          qb.whereNull('partner_commission_percent').whereNull('partner_commission_flat_amount');
        }
        if (q.search) {
          const term = `%${q.search}%`;
          qb.where((sub) => {
            sub
              .whereILike('unit_number', term)
              .orWhereILike('unit_code', term)
              .orWhereILike('unit_type', term)
              .orWhereILike('floor', term);
          });
        }
      };

      const countQb = db('units');
      applyFilters(countQb);
      const countRow = await countQb.count<{ count: string }[]>('id as count').first();
      const total = num(countRow?.count);

      const listQb = db('units');
      applyFilters(listQb);
      const unitRows = await listQb
        .orderBy('unit_number', 'asc')
        .orderBy('id', 'asc')
        .limit(q.limit)
        .offset((q.page - 1) * q.limit)
        .select(
          'id',
          'unit_code',
          'unit_number',
          'floor',
          'unit_type',
          'area_sqft',
          'price',
          'status',
          'partner_commission_percent',
          'partner_commission_flat_amount',
        );

      return sendSuccess(
        reply,
        {
          data: unitRows.map((u) => {
            const unitPct = nullableNum(u.partner_commission_percent);
            const unitFlat = nullableNum(u.partner_commission_flat_amount);
            const source =
              unitFlat !== null
                ? 'unit_flat_override'
                : unitPct !== null
                  ? 'unit_percent_override'
                  : 'project_default';

            return {
              id: Number(u.id),
              unit_code: String(u.unit_code ?? ''),
              unit_number: String(u.unit_number ?? ''),
              floor: String(u.floor ?? ''),
              unit_type: String(u.unit_type ?? ''),
              area_sqft: num(u.area_sqft),
              price: num(u.price),
              status: String(u.status ?? ''),
              partner_commission_percent: unitPct,
              partner_commission_flat_amount: unitFlat,
              effective_source: source,
              effective_percent: unitFlat !== null ? null : (unitPct ?? projectDefaultPct),
              effective_flat_amount: unitFlat,
            };
          }),
          pagination: {
            current_page: q.page,
            per_page: q.limit,
            total,
            total_pages: Math.max(1, Math.ceil(total / q.limit)),
          },
        },
        'Project units retrieved',
      );
    },
  );

  // Audit logs for a project's partner commission rule
  app.get(
    '/:projectId/audit-logs',
    { preHandler: readHandlers },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const { projectId } = parseOrThrow(projectIdParamSchema, req.params);
      const q = parseOrThrow(auditQuerySchema, req.query ?? {});

      const base = db('audit_logs')
        .where({ entity_type: 'partner_commission_rule', entity_id: projectId });

      const countRow = await base.clone().count<{ count: string }[]>('id as count').first();
      const total = num(countRow?.count);

      const rows = await base
        .clone()
        .orderBy('created_at', 'desc')
        .orderBy('id', 'desc')
        .limit(q.limit)
        .offset((q.page - 1) * q.limit)
        .select('id', 'action', 'entity_label', 'old_value', 'new_value', 'created_at');

      return sendSuccess(
        reply,
        {
          data: rows.map((r) => ({
            id: Number(r.id),
            action: String(r.action ?? ''),
            entity_label: r.entity_label ? String(r.entity_label) : null,
            old_value: typeof r.old_value === 'string' ? JSON.parse(r.old_value) : r.old_value,
            new_value: typeof r.new_value === 'string' ? JSON.parse(r.new_value) : r.new_value,
            created_at: r.created_at ? new Date(String(r.created_at)).toISOString() : null,
          })),
          pagination: {
            current_page: q.page,
            per_page: q.limit,
            total,
            total_pages: Math.max(1, Math.ceil(total / q.limit)),
          },
        },
        'Partner commission rule audit logs retrieved',
      );
    },
  );

  // Update project default partner commission % (Super Admin & Accountant ONLY)
  app.put(
    '/:projectId/default',
    { preHandler: writeHandlers },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const { projectId } = parseOrThrow(projectIdParamSchema, req.params);
      const { partner_commission_percent, reason } = parseOrThrow(defaultCommissionSchema, req.body ?? {});
      const actor = await getActorMeta(req);

      const result = await withTransaction(async (trx) => {
        const project = await trx('projects')
          .where({ id: projectId })
          .whereNull('deleted_at')
          .select('id', 'name', 'project_code', 'city_id', 'partner_commission_percent')
          .first();

        if (!project) throw new NotFoundError('Project not found');
        const oldPct = nullableNum(project.partner_commission_percent);

        await trx('projects')
          .where({ id: projectId })
          .update({
            partner_commission_percent,
            updated_at: trx.fn.now(),
          });

        await logAudit(
          {
            user_type: 'user',
            user_id: actor.userId,
            entity_type: 'partner_commission_rule',
            entity_id: projectId,
            entity_label: `${String(project.name)} (${String(project.project_code)}) — Project Default`,
            city_id: project.city_id ? Number(project.city_id) : null,
            action: oldPct === null ? 'create_default' : 'update_default',
            old_value: {
              scope: 'project_default',
              project_id: projectId,
              partner_commission_percent: oldPct,
            },
            new_value: {
              scope: 'project_default',
              project_id: projectId,
              partner_commission_percent,
              reason: reason ?? null,
              actor_name: actor.name,
              actor_role: actor.role,
              actor_id: actor.userId,
              summary: `${actor.name} (${actor.role}) changed project default partner rate from ${oldPct ?? 'None'}% to ${partner_commission_percent ?? 'None'}%${reason ? ` — ${reason}` : ''}`,
            },
            ip_address: actor.ipAddress,
            user_agent: actor.userAgent,
          },
          trx,
        );

        return { project_id: projectId, partner_commission_percent };
      });

      return sendSuccess(reply, result, 'Project default partner commission updated');
    },
  );

  // Update unit-wise partner commission override (Super Admin & Accountant ONLY)
  app.put(
    '/:projectId/units/:unitId',
    { preHandler: writeHandlers },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const { projectId, unitId } = parseOrThrow(unitParamsSchema, req.params);
      const input = parseOrThrow(unitCommissionSchema, req.body ?? {});
      const actor = await getActorMeta(req);

      const result = await withTransaction(async (trx) => {
        const unit = await trx('units as u')
          .join('projects as p', 'p.id', 'u.project_id')
          .where('u.id', unitId)
          .where('u.project_id', projectId)
          .whereNull('u.deleted_at')
          .select(
            'u.id',
            'u.unit_number',
            'u.partner_commission_percent',
            'u.partner_commission_flat_amount',
            'p.name as project_name',
            'p.city_id',
          )
          .first();

        if (!unit) throw new NotFoundError('Unit not found in this project');

        const oldPct = nullableNum(unit.partner_commission_percent);
        const oldFlat = nullableNum(unit.partner_commission_flat_amount);

        await trx('units').where({ id: unitId }).update({
          partner_commission_percent: input.partner_commission_percent,
          partner_commission_flat_amount: input.partner_commission_flat_amount,
          updated_by: actor.userId,
          updated_at: trx.fn.now(),
        });

        await logAudit(
          {
            user_type: 'user',
            user_id: actor.userId,
            entity_type: 'partner_commission_rule',
            entity_id: projectId,
            entity_label: `${String(unit.project_name)} — Unit ${String(unit.unit_number)}`,
            city_id: unit.city_id ? Number(unit.city_id) : null,
            action:
              oldPct === null && oldFlat === null
                ? 'create_unit_override'
                : input.partner_commission_percent === null && input.partner_commission_flat_amount === null
                  ? 'clear_unit_override'
                  : 'update_unit_override',
            old_value: {
              scope: 'unit_override',
              project_id: projectId,
              unit_id: unitId,
              unit_number: String(unit.unit_number),
              partner_commission_percent: oldPct,
              partner_commission_flat_amount: oldFlat,
            },
            new_value: {
              scope: 'unit_override',
              project_id: projectId,
              unit_id: unitId,
              unit_number: String(unit.unit_number),
              partner_commission_percent: input.partner_commission_percent,
              partner_commission_flat_amount: input.partner_commission_flat_amount,
              reason: input.reason ?? null,
              actor_name: actor.name,
              actor_role: actor.role,
              actor_id: actor.userId,
              summary: `${actor.name} (${actor.role}) updated Unit ${String(unit.unit_number)}: % ${oldPct ?? 'Default'} → ${input.partner_commission_percent ?? 'Default'}, Flat ₹${oldFlat ?? 'None'} → ₹${input.partner_commission_flat_amount ?? 'None'}${input.reason ? ` — ${input.reason}` : ''}`,
            },
            ip_address: actor.ipAddress,
            user_agent: actor.userAgent,
          },
          trx,
        );

        return {
          project_id: projectId,
          unit_id: unitId,
          unit_number: String(unit.unit_number),
          partner_commission_percent: input.partner_commission_percent,
          partner_commission_flat_amount: input.partner_commission_flat_amount,
        };
      });

      return sendSuccess(reply, result, 'Unit partner commission rule updated');
    },
  );

  // Recalculate ONLY pending_rate / missing_rate / exceeds_builder_rate partner_commissions rows
  app.post(
    '/recalculate-pending',
    { preHandler: writeHandlers },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const bodySchema = z.object({
        project_id: z.coerce.number().int().positive().optional(),
      });
      const { project_id } = parseOrThrow(bodySchema, req.body ?? {});
      const actor = await getActorMeta(req);

      const summary = await withTransaction(async (trx) => {
        const qb = trx('partner_commissions as pc')
          .join('bookings as b', 'b.id', 'pc.booking_id')
          .join('projects as p', 'p.id', 'b.project_id')
          .leftJoin('units as u', 'u.id', 'b.unit_id')
          .leftJoin('builder_commissions as bc', 'bc.id', 'pc.builder_commission_id')
          .where((w) => {
            w.where('pc.status', 'pending_rate').orWhereIn('pc.commission_source', [
              'missing_rate',
              'exceeds_builder_rate',
            ]);
          })
          .select(
            'pc.id',
            'pc.commission_base_amount_snapshot',
            'pc.base_amount',
            'b.booking_code',
            'b.project_id',
            'p.name as project_name',
            'p.city_id',
            'p.partner_commission_percent as project_pct',
            'u.partner_commission_percent as unit_pct',
            'u.partner_commission_flat_amount as unit_flat',
            'bc.expected_amount as builder_expected_amount',
          );

        if (project_id) {
          qb.where('b.project_id', project_id);
        }

        const rows = await qb;
        let recalculated = 0;
        let skipped = 0;

        for (const r of rows) {
          const base = num(r.commission_base_amount_snapshot || r.base_amount);
          const builderExpected = num(r.builder_expected_amount);
          const unitFlat = nullableNum(r.unit_flat);
          const unitPct = nullableNum(r.unit_pct);
          const projectPct = nullableNum(r.project_pct);

          let source: 'unit_flat_override' | 'unit_percent_override' | 'project_default' | null = null;
          let ratePercent = 0;
          let flatAmount = 0;
          let baseCommAmount = 0;
          let totalAmount = 0;

          if (unitFlat !== null && unitFlat >= 0) {
            source = 'unit_flat_override';
            flatAmount = Math.round(unitFlat * 100) / 100;
            totalAmount = flatAmount;
          } else if (unitPct !== null && unitPct >= 0) {
            source = 'unit_percent_override';
            ratePercent = unitPct;
            baseCommAmount = Math.round(((base * ratePercent) / 100) * 100) / 100;
            totalAmount = baseCommAmount;
          } else if (projectPct !== null && projectPct >= 0) {
            source = 'project_default';
            ratePercent = projectPct;
            baseCommAmount = Math.round(((base * ratePercent) / 100) * 100) / 100;
            totalAmount = baseCommAmount;
          }

          if (!source || (builderExpected > 0 && totalAmount > builderExpected)) {
            skipped += 1;
            continue;
          }

          await trx('partner_commissions')
            .where({ id: r.id })
            .update({
              commission_source: source,
              applicable_rate: ratePercent,
              calculated_amount: baseCommAmount,
              bonus_amount: flatAmount,
              total_amount: totalAmount,
              base_commission_amount: baseCommAmount,
              flat_bonus_amount: flatAmount,
              rate_percent_snapshot: ratePercent,
              flat_bonus_snapshot: flatAmount,
              status: 'calculated',
              calculated_at: new Date(),
              calculation_snapshot: JSON.stringify({
                booking_code: String(r.booking_code),
                commission_source: source,
                base_amount: base,
                rate_percent: ratePercent,
                flat_amount: flatAmount,
                total_amount: totalAmount,
                recalculated_by: actor.name,
              }),
              updated_at: trx.fn.now(),
            });

          await logAudit(
            {
              user_type: 'user',
              user_id: actor.userId,
              entity_type: 'partner_commission_rule',
              entity_id: Number(r.project_id),
              entity_label: `${String(r.project_name)} — Recalculate ${String(r.booking_code)}`,
              city_id: r.city_id ? Number(r.city_id) : null,
              action: 'recalculate_pending',
              old_value: { status: 'pending_rate', booking_code: String(r.booking_code) },
              new_value: {
                status: 'calculated',
                commission_source: source,
                rate_percent: ratePercent,
                total_amount: totalAmount,
                actor_name: actor.name,
                actor_role: actor.role,
                summary: `${actor.name} (${actor.role}) recalculated ${String(r.booking_code)} to ₹${totalAmount}`,
              },
              ip_address: actor.ipAddress,
              user_agent: actor.userAgent,
            },
            trx,
          );

          recalculated += 1;
        }

        return { checked: rows.length, recalculated, skipped };
      });

      return sendSuccess(
        reply,
        summary,
        `Recalculated ${summary.recalculated} pending-rate partner commission(s)`,
      );
    },
  );
}
