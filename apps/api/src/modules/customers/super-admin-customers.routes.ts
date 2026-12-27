import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { db } from '../../core/database/index.js';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';

const listQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  city_id: z.coerce.number().int().positive().optional(),
  source: z.string().trim().optional().default('all'),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export async function superAdminCustomersRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('super_admin')];

  app.get('/filters', { preHandler }, async (_req: FastifyRequest, reply: FastifyReply) => {
    const cities = await db('cities')
      .where({ status: 'active' })
      .whereNull('deleted_at')
      .orderBy('name', 'asc')
      .select('id', 'name');
    return sendSuccess(
      reply,
      {
        cities: cities.map((c) => ({ id: Number(c.id), name: String(c.name) })),
      },
      'Customer filters retrieved',
    );
  });

  app.get('/', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const q = parseOrThrow(listQuerySchema, req.query ?? {});

    const applyFilters = (qb: ReturnType<typeof db>) => {
      qb.whereNull('cu.deleted_at');
      if (q.city_id) {
        qb.where((sub) => {
          sub.where('cu.city_id', q.city_id).orWhereExists(function () {
            this.select(db.raw('1'))
              .from('leads as lf')
              .whereRaw('lf.customer_id = cu.id')
              .where('lf.city_id', q.city_id!)
              .whereNull('lf.deleted_at');
          });
        });
      }
      if (q.source && q.source !== 'all') {
        qb.where('cu.source', q.source);
      }
      if (q.search) {
        const term = `%${q.search}%`;
        qb.where((sub) => {
          sub
            .whereILike('cu.first_name', term)
            .orWhereILike('cu.last_name', term)
            .orWhereILike('cu.email', term)
            .orWhereILike('cu.mobile', term)
            .orWhereILike('cu.customer_code', term);
        });
      }
    };

    const countQb = db('customers as cu');
    applyFilters(countQb);
    const countRow = await countQb.count<{ count: string }[]>('cu.id as count').first();
    const total = Number(countRow?.count ?? 0);

    const listQb = db('customers as cu')
      .leftJoin('cities as c', 'c.id', 'cu.city_id')
      .leftJoin('partners as p', 'p.id', 'cu.source_partner_id');
    applyFilters(listQb);

    const rows = await listQb
      .select(
        'cu.id',
        'cu.customer_code',
        'cu.first_name',
        'cu.last_name',
        'cu.email',
        'cu.mobile',
        'cu.city_id',
        'c.name as city_name',
        'cu.source',
        'cu.source_partner_id',
        'p.name as partner_name',
        'cu.status',
        'cu.created_at',
        db.raw(
          '(SELECT COUNT(*)::int FROM leads l WHERE l.customer_id = cu.id AND l.deleted_at IS NULL) as lead_count',
        ),
      )
      .orderBy('cu.id', 'desc')
      .limit(q.limit)
      .offset((q.page - 1) * q.limit);

    return sendSuccess(
      reply,
      {
        data: rows.map((r) => ({
          id: Number(r.id),
          customer_code: String(r.customer_code ?? ''),
          name:
            `${String(r.first_name ?? '')} ${String(r.last_name ?? '')}`.trim() ||
            String(r.email ?? 'Customer'),
          email: r.email ? String(r.email) : null,
          mobile: String(r.mobile ?? ''),
          city: r.city_id ? { id: Number(r.city_id), name: String(r.city_name ?? '') } : null,
          source: String(r.source ?? 'direct'),
          source_partner: r.source_partner_id
            ? { id: Number(r.source_partner_id), name: String(r.partner_name ?? '') }
            : null,
          lead_count: Number(r.lead_count ?? 0),
          status: String(r.status ?? 'active'),
          created_at: r.created_at ? new Date(String(r.created_at)).toISOString() : null,
        })),
        pagination: {
          current_page: q.page,
          per_page: q.limit,
          total,
          total_pages: Math.max(1, Math.ceil(total / q.limit)),
        },
      },
      'Customers retrieved',
    );
  });
}
