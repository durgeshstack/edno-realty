import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { db, withTransaction } from '../../core/database/index.js';
import { ForbiddenError, NotFoundError } from '../../core/errors/index.js';
import { storageService } from '../../core/storage/index.js';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { signMediaFileUrl } from '../public/public.routes.js';
import { sendCreated, sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';

async function resolveCoverImageUrl(
  fileId: unknown,
  fallbackUrl: unknown,
  cache: Map<string, Promise<string | null>>,
): Promise<string | null> {
  if (fileId) {
    const id = String(fileId);
    let pending = cache.get(id);
    if (!pending) {
      pending = (async () => {
        try {
          const signed = await storageService.getFileSignedUrl(id, 3600);
          if (signed) return signed;
        } catch {
          // Fallback to HMAC-signed public media endpoint for local storage
        }
        return signMediaFileUrl(id, 3600);
      })();
      cache.set(id, pending);
    }
    return pending;
  }
  return fallbackUrl ? String(fallbackUrl) : null;
}

const publicQuerySchema = z.object({
  city_id: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().min(1).max(20).optional().default(10),
});

const slugParamSchema = z.object({
  slug: z.string().trim().min(1).max(60),
});

const collectionDetailQuerySchema = z.object({
  city_id: z.coerce.number().int().positive().optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(48).optional().default(12),
});

const adminQuerySchema = z.object({
  city_id: z.coerce.number().int().positive().optional(),
});

const assignSchema = z.object({
  collection_id: z.coerce.number().int().positive(),
  city_id: z.coerce.number().int().positive(),
  project_id: z.coerce.number().int().positive(),
  display_order: z.coerce.number().int().min(0).optional(),
});

const reorderSchema = z.object({
  collection_id: z.coerce.number().int().positive(),
  city_id: z.coerce.number().int().positive(),
  project_ids: z.array(z.coerce.number().int().positive()).min(1),
});

const itemIdParam = z.object({
  id: z.coerce.number().int().positive(),
});

function nullableNum(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function toDateOnly(v: unknown): string | null {
  if (!v) return null;
  if (v instanceof Date) {
    return `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, '0')}-${String(v.getDate()).padStart(2, '0')}`;
  }
  const s = String(v);
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null;
}

async function resolveAdminCityScope(req: FastifyRequest, requestedCityId?: number): Promise<number | null> {
  if (req.authUser?.role === 'super_admin') {
    return requestedCityId ?? null;
  }
  const userId = req.authUser?.sub ? Number(req.authUser.sub) : null;
  if (!userId) throw new ForbiddenError('Unauthorized');

  const assignment = await db('city_admins')
    .where({ user_id: userId })
    .select('city_id')
    .first();
  if (assignment?.city_id) {
    const allowedCityId = Number(assignment.city_id);
    if (requestedCityId && requestedCityId !== allowedCityId) {
      throw new ForbiddenError('You can only manage curated collections for your assigned city');
    }
    return allowedCityId;
  }
  throw new ForbiddenError('No city assigned to this city admin');
}

export async function curatedCollectionsPublicRoutes(app: FastifyInstance): Promise<void> {
  app.get('/curated-collections', async (req: FastifyRequest, reply: FastifyReply) => {
    const q = parseOrThrow(publicQuerySchema, req.query ?? {});

    const collections = await db('curated_collections')
      .where({ is_active: true })
      .orderBy('sort_order', 'asc')
      .orderBy('id', 'asc');

    const cfgAgg = db('project_configurations')
      .whereNull('deleted_at')
      .groupBy('project_id')
      .select(
        'project_id',
        db.raw('MIN(COALESCE(total_price, price_min)) as min_price'),
        db.raw('MAX(COALESCE(total_price, price_max)) as max_price'),
        db.raw('COALESCE(SUM(available_units), 0) as cfg_available_units'),
      )
      .as('cfg');

    const imgSub = db('project_media')
      .where('media_type', 'image')
      .distinctOn('project_id')
      .orderBy('project_id', 'asc')
      .orderBy('is_primary', 'desc')
      .orderBy('sort_order', 'asc')
      .orderBy('id', 'asc')
      .select('project_id', 'url as cover_image_url', 'file_id as cover_file_id')
      .as('pm');

    const itemsQb = db('curated_collection_projects as ccp')
      .join('projects as p', 'p.id', 'ccp.project_id')
      .join('builders as b', 'b.id', 'p.builder_id')
      .join('cities as c', 'c.id', 'p.city_id')
      .leftJoin(cfgAgg, 'cfg.project_id', 'p.id')
      .leftJoin(imgSub, 'pm.project_id', 'p.id')
      .where('ccp.is_active', true)
      .where('p.status', 'published')
      .whereNull('p.deleted_at')
      .orderBy('ccp.display_order', 'asc')
      .orderBy('ccp.id', 'asc')
      .select(
        'ccp.id as mapping_id',
        'ccp.collection_id',
        'ccp.city_id',
        'ccp.display_order',
        'p.id as project_id',
        'p.project_code',
        'p.name',
        'p.project_type',
        'p.location',
        'p.possession_date',
        'p.total_towers',
        'b.name as builder_name',
        'c.name as city_name',
        'cfg.min_price',
        'cfg.max_price',
        'cfg.cfg_available_units',
        'pm.cover_image_url',
        'pm.cover_file_id',
      );

    if (q.city_id) {
      itemsQb.where('ccp.city_id', q.city_id);
    }

    const itemRows = (await itemsQb) as Array<Record<string, unknown>>;
    const signedUrlCache = new Map<string, Promise<string | null>>();

    const byCollection = new Map<number, Array<Record<string, unknown>>>();
    for (const r of itemRows) {
      const cid = Number(r.collection_id);
      const list = byCollection.get(cid) ?? [];
      if (list.length < q.limit) {
        const coverImageUrl = await resolveCoverImageUrl(
          r.cover_file_id,
          r.cover_image_url,
          signedUrlCache,
        );
        list.push({
          mapping_id: Number(r.mapping_id),
          display_order: Number(r.display_order),
          project_id: Number(r.project_id),
          project_code: String(r.project_code ?? ''),
          name: String(r.name ?? ''),
          project_type: String(r.project_type ?? 'residential'),
          location: r.location ? String(r.location) : null,
          city_id: Number(r.city_id),
          city_name: String(r.city_name ?? ''),
          builder_name: String(r.builder_name ?? ''),
          possession_date: toDateOnly(r.possession_date),
          total_towers: nullableNum(r.total_towers),
          min_price: nullableNum(r.min_price),
          max_price: nullableNum(r.max_price),
          available_units: Number(r.cfg_available_units ?? 0),
          cover_image_url: coverImageUrl,
        });
        byCollection.set(cid, list);
      }
    }

    const result = collections.map((col) => ({
      id: Number(col.id),
      slug: String(col.slug),
      name: String(col.name),
      description: String(col.description),
      sort_order: Number(col.sort_order),
      projects: byCollection.get(Number(col.id)) ?? [],
    }));

    return sendSuccess(reply, { collections: result });
  });

  app.get('/curated-collections/:slug', async (req: FastifyRequest, reply: FastifyReply) => {
    const { slug } = parseOrThrow(slugParamSchema, req.params);
    const q = parseOrThrow(collectionDetailQuerySchema, req.query ?? {});

    const collection = await db('curated_collections')
      .where({ slug, is_active: true })
      .first();
    if (!collection) throw new NotFoundError('Collection not found');

    const countQb = db('curated_collection_projects as ccp')
      .join('projects as p', 'p.id', 'ccp.project_id')
      .where('ccp.collection_id', Number(collection.id))
      .where('ccp.is_active', true)
      .where('p.status', 'published')
      .whereNull('p.deleted_at');
    if (q.city_id) countQb.where('ccp.city_id', q.city_id);

    const countRow = await countQb.count<{ cnt: string | number }>('* as cnt').first();
    const total = Number(countRow?.cnt ?? 0);

    const cfgAgg = db('project_configurations')
      .whereNull('deleted_at')
      .groupBy('project_id')
      .select(
        'project_id',
        db.raw('MIN(COALESCE(total_price, price_min)) as min_price'),
        db.raw('MAX(COALESCE(total_price, price_max)) as max_price'),
        db.raw('COALESCE(SUM(available_units), 0) as cfg_available_units'),
      )
      .as('cfg');

    const imgSub = db('project_media')
      .where('media_type', 'image')
      .distinctOn('project_id')
      .orderBy('project_id', 'asc')
      .orderBy('is_primary', 'desc')
      .orderBy('sort_order', 'asc')
      .orderBy('id', 'asc')
      .select('project_id', 'url as cover_image_url', 'file_id as cover_file_id')
      .as('pm');

    const listQb = db('curated_collection_projects as ccp')
      .join('projects as p', 'p.id', 'ccp.project_id')
      .join('builders as b', 'b.id', 'p.builder_id')
      .join('cities as c', 'c.id', 'p.city_id')
      .leftJoin(cfgAgg, 'cfg.project_id', 'p.id')
      .leftJoin(imgSub, 'pm.project_id', 'p.id')
      .where('ccp.collection_id', Number(collection.id))
      .where('ccp.is_active', true)
      .where('p.status', 'published')
      .whereNull('p.deleted_at')
      .orderBy('ccp.display_order', 'asc')
      .orderBy('ccp.id', 'asc')
      .limit(q.limit)
      .offset((q.page - 1) * q.limit)
      .select(
        'ccp.id as mapping_id',
        'ccp.display_order',
        'p.id as project_id',
        'p.project_code',
        'p.name',
        'p.project_type',
        'p.location',
        'p.possession_date',
        'p.total_towers',
        'b.name as builder_name',
        'ccp.city_id',
        'c.name as city_name',
        'cfg.min_price',
        'cfg.max_price',
        'cfg.cfg_available_units',
        'pm.cover_image_url',
        'pm.cover_file_id',
      );
    if (q.city_id) listQb.where('ccp.city_id', q.city_id);

    const rows = (await listQb) as Array<Record<string, unknown>>;
    const signedUrlCache = new Map<string, Promise<string | null>>();

    const projects = await Promise.all(
      rows.map(async (r) => ({
        mapping_id: Number(r.mapping_id),
        display_order: Number(r.display_order),
        project_id: Number(r.project_id),
        project_code: String(r.project_code ?? ''),
        name: String(r.name ?? ''),
        project_type: String(r.project_type ?? 'residential'),
        location: r.location ? String(r.location) : null,
        city_id: Number(r.city_id),
        city_name: String(r.city_name ?? ''),
        builder_name: String(r.builder_name ?? ''),
        possession_date: toDateOnly(r.possession_date),
        total_towers: nullableNum(r.total_towers),
        min_price: nullableNum(r.min_price),
        max_price: nullableNum(r.max_price),
        available_units: Number(r.cfg_available_units ?? 0),
        cover_image_url: await resolveCoverImageUrl(
          r.cover_file_id,
          r.cover_image_url,
          signedUrlCache,
        ),
      })),
    );

    return sendSuccess(reply, {
      collection: {
        id: Number(collection.id),
        slug: String(collection.slug),
        name: String(collection.name),
        description: String(collection.description),
      },
      projects,
      pagination: {
        current_page: q.page,
        limit: q.limit,
        total,
        total_pages: Math.max(1, Math.ceil(total / q.limit)),
      },
    });
  });
}

export async function curatedCollectionsAdminRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/',
    { preHandler: [authenticate, requireRoles('super_admin', 'city_admin')] },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const q = parseOrThrow(adminQuerySchema, req.query ?? {});
      const scopedCityId = await resolveAdminCityScope(req, q.city_id);

      const citiesQb = db('cities')
        .where({ status: 'active' })
        .orderBy('name', 'asc')
        .select('id', 'name');
      if (scopedCityId && req.authUser?.role === 'city_admin') {
        citiesQb.where('id', scopedCityId);
      }
      const cities = await citiesQb;
      const effectiveCityId =
        scopedCityId ?? (cities.length > 0 ? Number(cities[0]!.id) : null);

      const collections = await db('curated_collections')
        .orderBy('sort_order', 'asc')
        .orderBy('id', 'asc');

      const mappings = effectiveCityId
        ? await db('curated_collection_projects as ccp')
            .join('projects as p', 'p.id', 'ccp.project_id')
            .join('builders as b', 'b.id', 'p.builder_id')
            .where('ccp.city_id', effectiveCityId)
            .whereNull('p.deleted_at')
            .orderBy('ccp.display_order', 'asc')
            .orderBy('ccp.id', 'asc')
            .select(
              'ccp.id',
              'ccp.collection_id',
              'ccp.city_id',
              'ccp.project_id',
              'ccp.display_order',
              'ccp.is_active',
              'p.name as project_name',
              'p.project_code',
              'p.status as project_status',
              'b.name as builder_name',
            )
        : [];

      const availableProjects = effectiveCityId
        ? await db('projects as p')
            .join('builders as b', 'b.id', 'p.builder_id')
            .where('p.city_id', effectiveCityId)
            .where('p.status', 'published')
            .whereNull('p.deleted_at')
            .orderBy('p.name', 'asc')
            .select('p.id', 'p.name', 'p.project_code', 'b.name as builder_name')
        : [];

      return sendSuccess(reply, {
        selected_city_id: effectiveCityId,
        cities: cities.map((c) => ({ id: Number(c.id), name: String(c.name) })),
        collections: collections.map((col) => ({
          id: Number(col.id),
          slug: String(col.slug),
          name: String(col.name),
          description: String(col.description),
          sort_order: Number(col.sort_order),
          items: mappings
            .filter((m) => Number(m.collection_id) === Number(col.id))
            .map((m) => ({
              id: Number(m.id),
              collection_id: Number(m.collection_id),
              city_id: Number(m.city_id),
              project_id: Number(m.project_id),
              display_order: Number(m.display_order),
              project_name: String(m.project_name),
              project_code: String(m.project_code),
              project_status: String(m.project_status),
              builder_name: String(m.builder_name),
            })),
        })),
        available_projects: availableProjects.map((p) => ({
          id: Number(p.id),
          name: String(p.name),
          project_code: String(p.project_code),
          builder_name: String(p.builder_name),
        })),
      });
    },
  );

  app.post(
    '/assign',
    { preHandler: [authenticate, requireRoles('super_admin', 'city_admin')] },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const body = parseOrThrow(assignSchema, req.body ?? {});
      const allowedCityId = await resolveAdminCityScope(req, body.city_id);
      const cityId = allowedCityId ?? body.city_id;

      const project = await db('projects')
        .where({ id: body.project_id, city_id: cityId })
        .whereNull('deleted_at')
        .first();
      if (!project) throw new NotFoundError('Project not found in the selected city');

      const maxRow = await db('curated_collection_projects')
        .where({ collection_id: body.collection_id, city_id: cityId })
        .max<{ max_order: string | number }>('display_order as max_order')
        .first();

      const nextOrder =
        body.display_order ?? Number(maxRow?.max_order ?? 0) + 1;

      const actorId = req.authUser?.sub ? Number(req.authUser.sub) : null;
      const [row] = await db('curated_collection_projects')
        .insert({
          collection_id: body.collection_id,
          city_id: cityId,
          project_id: body.project_id,
          display_order: nextOrder,
          assigned_by: actorId,
        })
        .onConflict(['collection_id', 'city_id', 'project_id'])
        .merge({
          is_active: true,
          display_order: nextOrder,
          updated_at: db.fn.now(),
        })
        .returning('*');

      return sendCreated(reply, row, 'Project added to collection');
    },
  );

  app.put(
    '/reorder',
    { preHandler: [authenticate, requireRoles('super_admin', 'city_admin')] },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const body = parseOrThrow(reorderSchema, req.body ?? {});
      const allowedCityId = await resolveAdminCityScope(req, body.city_id);
      const cityId = allowedCityId ?? body.city_id;

      await withTransaction(async (trx) => {
        for (let i = 0; i < body.project_ids.length; i += 1) {
          await trx('curated_collection_projects')
            .where({
              collection_id: body.collection_id,
              city_id: cityId,
              project_id: body.project_ids[i],
            })
            .update({ display_order: i + 1, updated_at: trx.fn.now() });
        }
      });

      return sendSuccess(reply, { reordered: true }, 'Collection order updated');
    },
  );

  app.delete(
    '/items/:id',
    { preHandler: [authenticate, requireRoles('super_admin', 'city_admin')] },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const { id } = parseOrThrow(itemIdParam, req.params);
      const existing = await db('curated_collection_projects').where({ id }).first();
      if (!existing) throw new NotFoundError('Collection assignment not found');

      await resolveAdminCityScope(req, Number(existing.city_id));
      await db('curated_collection_projects').where({ id }).delete();

      return sendSuccess(reply, { deleted: true }, 'Removed from collection');
    },
  );
}
