import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { HTTP_STATUS } from '@real-estate/shared';
import { db, withTransaction } from '../../core/database/index.js';
import { BadRequestError, ForbiddenError, NotFoundError } from '../../core/errors/index.js';
import { buildCacheKey, cacheDelete } from '../../core/redis/index.js';
import { storageService } from '../../core/storage/index.js';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { logAudit } from '../audit/audit.service.js';
import { sendCreated, sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';

const projectIdParam = z.object({ projectId: z.coerce.number().int().positive() });
const configParams = z.object({
  projectId: z.coerce.number().int().positive(),
  configId: z.coerce.number().int().positive(),
});

const upsertConfigSchema = z.object({
  variant_name: z.string().trim().min(1, 'Variant name is required').max(150),
  unit_type: z.string().trim().max(80).nullable().optional(),
  total_units: z.coerce.number().int().min(0).max(100000),
  available_units: z.coerce.number().int().min(0).max(100000).optional(),
  area_min_sqft: z.coerce.number().min(0).nullable().optional(),
  area_max_sqft: z.coerce.number().min(0).nullable().optional(),
  price_min: z.coerce.number().min(0).nullable().optional(),
  price_max: z.coerce.number().min(0).nullable().optional(),
  super_builtup_area_sqft: z.coerce.number().min(0).nullable().optional(),
  carpet_area_sqft: z.coerce.number().min(0).nullable().optional(),
  total_price: z.coerce.number().min(0).nullable().optional(),
  video_link: z
    .string()
    .trim()
    .max(1000)
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

const commissionOverrideSchema = z.object({
  percent: z.coerce.number().min(0).max(100).nullable(),
  flat_amount: z.coerce.number().min(0).nullable(),
  reason: z.string().trim().max(500).optional(),
});

function nullableNum(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function mapRow(r: Record<string, unknown>, projectBuilderDefault: number | null, projectPartnerDefault: number | null) {
  const bPct = nullableNum(r.builder_commission_percent);
  const bFlat = nullableNum(r.builder_commission_flat_amount);
  const pPct = nullableNum(r.partner_commission_percent);
  const pFlat = nullableNum(r.partner_commission_flat_amount);

  return {
    id: Number(r.id),
    project_id: Number(r.project_id),
    variant_name: String(r.variant_name ?? ''),
    unit_type: r.unit_type ? String(r.unit_type) : null,
    total_units: Number(r.total_units ?? 0),
    available_units: Number(r.available_units ?? 0),
    area_min_sqft: nullableNum(r.area_min_sqft),
    area_max_sqft: nullableNum(r.area_max_sqft),
    price_min: nullableNum(r.price_min),
    price_max: nullableNum(r.price_max),
    super_builtup_area_sqft:
      nullableNum(r.super_builtup_area_sqft) ??
      nullableNum(r.area_max_sqft) ??
      nullableNum(r.area_min_sqft),
    carpet_area_sqft:
      nullableNum(r.carpet_area_sqft) ?? nullableNum(r.area_min_sqft),
    total_price:
      nullableNum(r.total_price) ??
      nullableNum(r.price_min) ??
      nullableNum(r.price_max),
    reference_doc_url: r.reference_doc_url ? String(r.reference_doc_url) : null,
    reference_doc_name: r.reference_doc_name ? String(r.reference_doc_name) : null,
    video_link: r.video_link ? String(r.video_link) : null,
    builder_commission_percent: bPct,
    builder_commission_flat_amount: bFlat,
    builder_effective_source:
      bFlat !== null ? 'variant_flat_override' : bPct !== null ? 'variant_percent_override' : 'project_default',
    builder_effective_percent: bFlat !== null ? null : (bPct ?? projectBuilderDefault),
    partner_commission_percent: pPct,
    partner_commission_flat_amount: pFlat,
    partner_effective_source:
      pFlat !== null ? 'variant_flat_override' : pPct !== null ? 'variant_percent_override' : 'project_default',
    partner_effective_percent: pFlat !== null ? null : (pPct ?? projectPartnerDefault),
    sort_order: Number(r.sort_order ?? 0),
    created_at: r.created_at ? new Date(String(r.created_at)).toISOString() : null,
  };
}

async function resolveBuilderId(req: FastifyRequest): Promise<number | null> {
  if (req.authUser?.role !== 'builder') return null;
  const email = req.authUser?.email?.toLowerCase();
  if (email) {
    const b = await db('builders')
      .whereRaw('LOWER(login_email) = ? OR LOWER(contact_email) = ?', [email, email])
      .whereNull('deleted_at')
      .select('id')
      .first();
    if (b?.id) return Number(b.id);
  }
  const directId = Number(req.authUser?.sub);
  if (Number.isInteger(directId) && directId > 0) {
    const b = await db('builders').where({ id: directId }).whereNull('deleted_at').select('id').first();
    if (b?.id) return Number(b.id);
  }
  throw new ForbiddenError('Builder account not found');
}

export async function projectConfigurationsRoutes(app: FastifyInstance): Promise<void> {
  // Builder-scoped paginated list of all variants across builder's projects (for /builder/inventory)
  app.get(
    '/builder',
    { preHandler: [authenticate, requireRoles('builder', 'super_admin')] },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const q = parseOrThrow(
        z.object({
          search: z.string().trim().max(120).optional(),
          project_id: z.coerce.number().int().positive().optional(),
          page: z.coerce.number().int().positive().default(1),
          limit: z.coerce.number().int().min(1).max(100).default(25),
        }),
        req.query ?? {},
      );
      const builderId = await resolveBuilderId(req);

      const applyFilters = (qb: ReturnType<typeof db>) => {
        qb.whereNull('pc.deleted_at').whereNull('p.deleted_at');
        if (builderId !== null) qb.where('p.builder_id', builderId);
        if (q.project_id) qb.where('pc.project_id', q.project_id);
        if (q.search) {
          const term = `%${q.search}%`;
          qb.where((sub) => {
            sub
              .whereILike('pc.variant_name', term)
              .orWhereILike('pc.unit_type', term)
              .orWhereILike('p.name', term)
              .orWhereILike('p.project_code', term);
          });
        }
      };

      const countQb = db('project_configurations as pc').join('projects as p', 'p.id', 'pc.project_id');
      applyFilters(countQb);
      const countRow = await countQb.count<{ count: string }[]>('pc.id as count').first();
      const total = Number(countRow?.count ?? 0);

      const statsQb = db('project_configurations as pc').join('projects as p', 'p.id', 'pc.project_id');
      applyFilters(statsQb);
      const statsRow = await statsQb
        .select(
          db.raw('COUNT(*)::int as total_variants'),
          db.raw('COALESCE(SUM(pc.total_units), 0)::int as total_units'),
          db.raw('COALESCE(SUM(pc.available_units), 0)::int as available_units'),
        )
        .first();

      const listQb = db('project_configurations as pc')
        .join('projects as p', 'p.id', 'pc.project_id')
        .leftJoin('cities as c', 'c.id', 'p.city_id');
      applyFilters(listQb);
      const rows = await listQb
        .select(
          'pc.*',
          'p.name as project_name',
          'p.project_code',
          'p.status as project_status',
          'p.builder_commission_percent as proj_b_pct',
          'p.partner_commission_percent as proj_p_pct',
          'c.name as city_name',
        )
        .orderBy('p.name', 'asc')
        .orderBy('pc.sort_order', 'asc')
        .orderBy('pc.id', 'asc')
        .limit(q.limit)
        .offset((q.page - 1) * q.limit);

      const projectsQb = db('projects').whereNull('deleted_at').orderBy('name', 'asc').select('id', 'name', 'project_code');
      if (builderId !== null) projectsQb.where('builder_id', builderId);
      const projects = await projectsQb;

      return sendSuccess(
        reply,
        {
          data: rows.map((r) => ({
            ...mapRow(
              r as Record<string, unknown>,
              nullableNum(r.proj_b_pct),
              nullableNum(r.proj_p_pct),
            ),
            project_name: String(r.project_name ?? ''),
            project_code: String(r.project_code ?? ''),
            project_status: String(r.project_status ?? ''),
            city_name: r.city_name ? String(r.city_name) : null,
          })),
          stats: {
            total_variants: Number(statsRow?.total_variants ?? 0),
            total_units: Number(statsRow?.total_units ?? 0),
            available_units: Number(statsRow?.available_units ?? 0),
          },
          projects: projects.map((p) => ({
            id: Number(p.id),
            name: String(p.name ?? ''),
            project_code: String(p.project_code ?? ''),
          })),
          pagination: {
            current_page: q.page,
            per_page: q.limit,
            total,
            total_pages: Math.max(1, Math.ceil(total / q.limit)),
          },
        },
        'Builder inventory variants retrieved',
      );
    },
  );

  // Public read endpoint for project view & portals
  app.get('/projects/:projectId', async (req: FastifyRequest, reply: FastifyReply) => {
    const { projectId } = parseOrThrow(projectIdParam, req.params);
    const project = await db('projects')
      .where({ id: projectId })
      .whereNull('deleted_at')
      .select('id', 'builder_commission_percent', 'partner_commission_percent')
      .first();
    if (!project) throw new NotFoundError('Project not found');

    const rows = await db('project_configurations')
      .where({ project_id: projectId })
      .whereNull('deleted_at')
      .orderBy('sort_order', 'asc')
      .orderBy('id', 'asc');

    const bDef = nullableNum(project.builder_commission_percent);
    const pDef = nullableNum(project.partner_commission_percent);
    return sendSuccess(
      reply,
      rows.map((r) => mapRow(r as Record<string, unknown>, bDef, pDef)),
      'Project configurations retrieved',
    );
  });

  // Create configuration / variant (Builder owner or Super Admin)
  app.post(
    '/projects/:projectId',
    { preHandler: [authenticate, requireRoles('builder', 'super_admin')] },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const { projectId } = parseOrThrow(projectIdParam, req.params);
      const body = parseOrThrow(upsertConfigSchema, req.body ?? {});
      const builderId = await resolveBuilderId(req);

      const project = await db('projects')
        .where({ id: projectId })
        .whereNull('deleted_at')
        .select('id', 'builder_id', 'builder_commission_percent', 'partner_commission_percent')
        .first();
      if (!project) throw new NotFoundError('Project not found');
      if (builderId !== null && Number(project.builder_id) !== builderId) {
        throw new ForbiddenError('Cannot modify another builder’s project');
      }

      const maxSortRow = await db('project_configurations')
        .where({ project_id: projectId })
        .whereNull('deleted_at')
        .max<{ max_sort: string | number }>('sort_order as max_sort')
        .first();

      const actorId = req.authUser?.sub ? Number(req.authUser.sub) : null;
      const superBuiltup = body.super_builtup_area_sqft ?? null;
      const carpetArea = body.carpet_area_sqft ?? null;
      const totalPrice = body.total_price ?? null;
      const [inserted] = await db('project_configurations')
        .insert({
          project_id: projectId,
          variant_name: body.variant_name,
          unit_type: body.unit_type ?? null,
          total_units: body.total_units,
          available_units: body.available_units ?? body.total_units,
          super_builtup_area_sqft: superBuiltup,
          carpet_area_sqft: carpetArea,
          total_price: totalPrice,
          // Keep legacy min/max columns in sync for discovery/filter queries.
          area_min_sqft: carpetArea ?? superBuiltup ?? body.area_min_sqft ?? null,
          area_max_sqft: superBuiltup ?? carpetArea ?? body.area_max_sqft ?? null,
          price_min: totalPrice ?? body.price_min ?? null,
          price_max: totalPrice ?? body.price_max ?? null,
          video_link: body.video_link ?? null,
          sort_order: Number(maxSortRow?.max_sort ?? 0) + 1,
          created_by: actorId,
          updated_by: actorId,
        })
        .returning('*');

      await cacheDelete(buildCacheKey('customer', 'project', 'detail', projectId));

      return sendCreated(
        reply,
        mapRow(
          inserted as Record<string, unknown>,
          nullableNum(project.builder_commission_percent),
          nullableNum(project.partner_commission_percent),
        ),
        'Configuration added',
      );
    },
  );

  // Update configuration / variant
  app.put(
    '/projects/:projectId/:configId',
    { preHandler: [authenticate, requireRoles('builder', 'super_admin')] },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const { projectId, configId } = parseOrThrow(configParams, req.params);
      const body = parseOrThrow(upsertConfigSchema, req.body ?? {});
      const builderId = await resolveBuilderId(req);

      const project = await db('projects')
        .where({ id: projectId })
        .whereNull('deleted_at')
        .select('id', 'builder_id', 'builder_commission_percent', 'partner_commission_percent')
        .first();
      if (!project) throw new NotFoundError('Project not found');
      if (builderId !== null && Number(project.builder_id) !== builderId) {
        throw new ForbiddenError('Cannot modify another builder’s project');
      }

      const existing = await db('project_configurations')
        .where({ id: configId, project_id: projectId })
        .whereNull('deleted_at')
        .first();
      if (!existing) throw new NotFoundError('Configuration not found');

      const actorId = req.authUser?.sub ? Number(req.authUser.sub) : null;
      const superBuiltup = body.super_builtup_area_sqft ?? null;
      const carpetArea = body.carpet_area_sqft ?? null;
      const totalPrice = body.total_price ?? null;
      const [updated] = await db('project_configurations')
        .where({ id: configId })
        .update({
          variant_name: body.variant_name,
          unit_type: body.unit_type ?? null,
          total_units: body.total_units,
          available_units: body.available_units ?? body.total_units,
          super_builtup_area_sqft: superBuiltup,
          carpet_area_sqft: carpetArea,
          total_price: totalPrice,
          // Keep legacy min/max columns in sync for discovery/filter queries.
          area_min_sqft: carpetArea ?? superBuiltup ?? body.area_min_sqft ?? null,
          area_max_sqft: superBuiltup ?? carpetArea ?? body.area_max_sqft ?? null,
          price_min: totalPrice ?? body.price_min ?? null,
          price_max: totalPrice ?? body.price_max ?? null,
          video_link: body.video_link ?? null,
          updated_by: actorId,
          updated_at: db.fn.now(),
        })
        .returning('*');

      await cacheDelete(buildCacheKey('customer', 'project', 'detail', projectId));

      return sendSuccess(
        reply,
        mapRow(
          updated as Record<string, unknown>,
          nullableNum(project.builder_commission_percent),
          nullableNum(project.partner_commission_percent),
        ),
        'Configuration updated',
      );
    },
  );

  // Soft-delete configuration / variant
  app.delete(
    '/projects/:projectId/:configId',
    { preHandler: [authenticate, requireRoles('builder', 'super_admin')] },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const { projectId, configId } = parseOrThrow(configParams, req.params);
      const builderId = await resolveBuilderId(req);

      const project = await db('projects')
        .where({ id: projectId })
        .whereNull('deleted_at')
        .select('id', 'builder_id')
        .first();
      if (!project) throw new NotFoundError('Project not found');
      if (builderId !== null && Number(project.builder_id) !== builderId) {
        throw new ForbiddenError('Cannot modify another builder’s project');
      }

      await db('project_configurations')
        .where({ id: configId, project_id: projectId })
        .whereNull('deleted_at')
        .update({ deleted_at: db.fn.now(), updated_at: db.fn.now() });

      await cacheDelete(buildCacheKey('customer', 'project', 'detail', projectId));

      return sendSuccess(reply, { deleted: true, id: configId }, 'Configuration deleted');
    },
  );

  // Upload reference doc (PDF / JPG / PNG / WEBP) for a variant
  app.post(
    '/projects/:projectId/:configId/doc',
    { preHandler: [authenticate, requireRoles('builder', 'super_admin')] },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const { projectId, configId } = parseOrThrow(configParams, req.params);
      const builderId = await resolveBuilderId(req);

      if (!req.isMultipart()) {
        throw new BadRequestError('Expected multipart/form-data upload.');
      }

      const project = await db('projects')
        .where({ id: projectId })
        .whereNull('deleted_at')
        .select('id', 'builder_id')
        .first();
      if (!project) throw new NotFoundError('Project not found');
      if (builderId !== null && Number(project.builder_id) !== builderId) {
        throw new ForbiddenError('Cannot modify another builder’s project');
      }

      const existing = await db('project_configurations')
        .where({ id: configId, project_id: projectId })
        .whereNull('deleted_at')
        .first();
      if (!existing) throw new NotFoundError('Configuration not found');

      let filePart: { filename: string; mimetype: string; buffer: Buffer } | null = null;
      for await (const part of req.parts({ limits: { fileSize: 10 * 1024 * 1024, files: 1 } })) {
        if (part.type === 'file') {
          filePart = {
            filename: part.filename || 'reference-doc',
            mimetype: part.mimetype || 'application/octet-stream',
            buffer: await part.toBuffer(),
          };
        }
      }
      if (!filePart) throw new BadRequestError('No file uploaded.');

      const stored = await storageService.uploadFile({
        category: 'projects',
        originalName: filePart.filename,
        mimeType: filePart.mimetype,
        buffer: filePart.buffer,
        uploadedBy: null,
        allowedMimeTypes: [
          'application/pdf',
          'image/jpeg',
          'image/png',
          'image/webp',
          'application/vnd.ms-powerpoint',
          'application/vnd.openxmlformats-officedocument.presentationml.presentation',
          'application/vnd.ms-excel',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'application/msword',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'text/csv',
        ],
        maxSizeBytes: 20 * 1024 * 1024,
        metadata: { project_id: projectId, configuration_id: configId },
      });

      const docUrl = `/api/v1/project-configurations/files/${stored.id}`;
      await db('project_configurations').where({ id: configId }).update({
        reference_doc_url: docUrl,
        reference_doc_name: filePart.filename,
        updated_at: db.fn.now(),
      });

      return sendSuccess(
        reply,
        { id: configId, reference_doc_url: docUrl, reference_doc_name: filePart.filename },
        'Reference document uploaded',
        HTTP_STATUS.CREATED,
      );
    },
  );

  // Public file download/preview for configuration reference docs
  app.get('/files/:fileId', async (req: FastifyRequest, reply: FastifyReply) => {
    const { fileId } = parseOrThrow(z.object({ fileId: z.string().trim().min(1) }), req.params);
    const file = await storageService.downloadFile(fileId);
    const safeName = file.originalName.replace(/"/g, '');
    return reply
      .removeHeader('X-Frame-Options')
      .header('Content-Type', file.mimeType)
      .header('Content-Disposition', `inline; filename="${safeName}"`)
      .header('Cross-Origin-Resource-Policy', 'cross-origin')
      .header('Content-Security-Policy', "frame-ancestors 'self' http://localhost:3000 https://ednorealty.com https://*.ednorealty.com")
      .header('Cache-Control', 'public, max-age=3600')
      .send(file.buffer);
  });

  // Override Builder Commission per Variant (Super Admin & Accountant ONLY)
  app.put(
    '/projects/:projectId/:configId/builder-commission',
    { preHandler: [authenticate, requireRoles('super_admin', 'accountant')] },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const { projectId, configId } = parseOrThrow(configParams, req.params);
      const body = parseOrThrow(commissionOverrideSchema, req.body ?? {});
      const actorId = req.authUser?.sub ? Number(req.authUser.sub) : null;
      const actorRole = String(req.authUser?.role ?? 'unknown');

      await withTransaction(async (trx) => {
        const row = await trx('project_configurations as pc')
          .join('projects as p', 'p.id', 'pc.project_id')
          .where({ 'pc.id': configId, 'pc.project_id': projectId })
          .whereNull('pc.deleted_at')
          .select('pc.*', 'p.name as project_name', 'p.city_id')
          .first();
        if (!row) throw new NotFoundError('Configuration not found');

        await trx('project_configurations').where({ id: configId }).update({
          builder_commission_percent: body.percent,
          builder_commission_flat_amount: body.flat_amount,
          updated_by: actorId,
          updated_at: trx.fn.now(),
        });

        await logAudit(
          {
            user_type: 'user',
            user_id: actorId,
            entity_type: 'builder_commission_rule',
            entity_id: projectId,
            entity_label: `${String(row.project_name)} — Variant ${String(row.variant_name)}`,
            city_id: row.city_id ? Number(row.city_id) : null,
            action: 'update_variant_override',
            old_value: {
              percent: nullableNum(row.builder_commission_percent),
              flat_amount: nullableNum(row.builder_commission_flat_amount),
            },
            new_value: {
              percent: body.percent,
              flat_amount: body.flat_amount,
              summary: `(${actorRole}) updated variant "${String(row.variant_name)}" builder rate: % ${body.percent ?? 'Default'}, Flat ₹${body.flat_amount ?? 'None'}${body.reason ? ` — ${body.reason}` : ''}`,
            },
            ip_address: req.ip ?? null,
            user_agent: req.headers['user-agent'] ?? null,
          },
          trx,
        );
      });

      return sendSuccess(reply, { project_id: projectId, config_id: configId }, 'Variant builder commission saved');
    },
  );

  // Override Partner Commission per Variant (Super Admin & Accountant ONLY)
  app.put(
    '/projects/:projectId/:configId/partner-commission',
    { preHandler: [authenticate, requireRoles('super_admin', 'accountant')] },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const { projectId, configId } = parseOrThrow(configParams, req.params);
      const body = parseOrThrow(commissionOverrideSchema, req.body ?? {});
      const actorId = req.authUser?.sub ? Number(req.authUser.sub) : null;
      const actorRole = String(req.authUser?.role ?? 'unknown');

      await withTransaction(async (trx) => {
        const row = await trx('project_configurations as pc')
          .join('projects as p', 'p.id', 'pc.project_id')
          .where({ 'pc.id': configId, 'pc.project_id': projectId })
          .whereNull('pc.deleted_at')
          .select('pc.*', 'p.name as project_name', 'p.city_id')
          .first();
        if (!row) throw new NotFoundError('Configuration not found');

        await trx('project_configurations').where({ id: configId }).update({
          partner_commission_percent: body.percent,
          partner_commission_flat_amount: body.flat_amount,
          updated_by: actorId,
          updated_at: trx.fn.now(),
        });

        await logAudit(
          {
            user_type: 'user',
            user_id: actorId,
            entity_type: 'partner_commission_rule',
            entity_id: projectId,
            entity_label: `${String(row.project_name)} — Variant ${String(row.variant_name)}`,
            city_id: row.city_id ? Number(row.city_id) : null,
            action: 'update_variant_override',
            old_value: {
              percent: nullableNum(row.partner_commission_percent),
              flat_amount: nullableNum(row.partner_commission_flat_amount),
            },
            new_value: {
              percent: body.percent,
              flat_amount: body.flat_amount,
              summary: `(${actorRole}) updated variant "${String(row.variant_name)}" partner rate: % ${body.percent ?? 'Default'}, Flat ₹${body.flat_amount ?? 'None'}${body.reason ? ` — ${body.reason}` : ''}`,
            },
            ip_address: req.ip ?? null,
            user_agent: req.headers['user-agent'] ?? null,
          },
          trx,
        );
      });

      return sendSuccess(reply, { project_id: projectId, config_id: configId }, 'Variant partner commission saved');
    },
  );
}
