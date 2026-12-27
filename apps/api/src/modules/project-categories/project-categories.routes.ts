import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { FieldConfigMap, SubCategoryFieldConfig } from '@real-estate/validation';
import { db } from '../../core/database/index.js';
import { cacheGet, cacheSet } from '../../core/redis/index.js';
import { authenticate } from '../../middleware/auth.middleware.js';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';

export const PROJECT_CATEGORIES_TREE_CACHE_KEY = 'project_categories_tree_v2';
const CACHE_TTL_SECONDS = 300; // 5 minutes
let memoryTreeCache: { value: ProjectCategoryTreePayload; expiresAt: number } | null = null;

const categoryIdParamSchema = z.object({ id: z.coerce.number().int().positive() });
const unitTypesQuerySchema = z.object({
  sub_category_ids: z.string().trim().optional(),
});

export interface ProjectCategoryTreePayload {
  categories: Array<{
    id: number;
    code: string;
    name: string;
    sort_order: number;
    sub_categories: Array<{
      id: number;
      code: string;
      name: string;
      sort_order: number;
      unit_types: Array<{ id: number; code: string; name: string; sort_order: number }>;
    }>;
  }>;
  field_config: FieldConfigMap;
}

export async function getProjectCategoriesTree(): Promise<ProjectCategoryTreePayload> {
  if (memoryTreeCache && memoryTreeCache.expiresAt > Date.now()) {
    return memoryTreeCache.value;
  }
  try {
    const cached = await cacheGet<ProjectCategoryTreePayload>(PROJECT_CATEGORIES_TREE_CACHE_KEY);
    if (cached) {
      memoryTreeCache = { value: cached, expiresAt: Date.now() + CACHE_TTL_SECONDS * 1000 };
      return cached;
    }
  } catch {
    // Fallback to DB
  }

  const [catRows, subRows, unitTypeRows] = await Promise.all([
    db('project_categories')
      .where({ is_active: true })
      .orderBy('sort_order', 'asc')
      .orderBy('id', 'asc')
      .select('id', 'code', 'name', 'sort_order'),
    db('project_sub_categories')
      .where({ is_active: true })
      .orderBy('sort_order', 'asc')
      .orderBy('id', 'asc')
      .select('id', 'category_id', 'code', 'name', 'sort_order', 'field_config'),
    db('project_unit_types')
      .where({ is_active: true })
      .orderBy('sort_order', 'asc')
      .orderBy('id', 'asc')
      .select('id', 'sub_category_id', 'code', 'name', 'sort_order'),
  ]);

  const unitTypesBySub = new Map<number, Array<{ id: number; code: string; name: string; sort_order: number }>>();
  for (const ut of unitTypeRows as Array<Record<string, unknown>>) {
    const subId = Number(ut.sub_category_id);
    const list = unitTypesBySub.get(subId) ?? [];
    list.push({
      id: Number(ut.id),
      code: String(ut.code),
      name: String(ut.name),
      sort_order: Number(ut.sort_order ?? 0),
    });
    unitTypesBySub.set(subId, list);
  }

  const subsByCat = new Map<
    number,
    Array<{
      id: number;
      code: string;
      name: string;
      sort_order: number;
      unit_types: Array<{ id: number; code: string; name: string; sort_order: number }>;
    }>
  >();
  const fieldConfig: FieldConfigMap = {};

  for (const s of subRows as Array<Record<string, unknown>>) {
    const subId = Number(s.id);
    const catId = Number(s.category_id);
    const code = String(s.code);
    const list = subsByCat.get(catId) ?? [];
    list.push({
      id: subId,
      code,
      name: String(s.name),
      sort_order: Number(s.sort_order ?? 0),
      unit_types: unitTypesBySub.get(subId) ?? [],
    });
    subsByCat.set(catId, list);
    fieldConfig[code] = (s.field_config as SubCategoryFieldConfig) ?? {
      visible: ['total_floors', 'parking', 'amenities'],
      required: [],
    };
  }

  const payload: ProjectCategoryTreePayload = {
    categories: (catRows as Array<Record<string, unknown>>).map((c) => {
      const id = Number(c.id);
      return {
        id,
        code: String(c.code),
        name: String(c.name),
        sort_order: Number(c.sort_order ?? 0),
        sub_categories: subsByCat.get(id) ?? [],
      };
    }),
    field_config: fieldConfig,
  };

  memoryTreeCache = { value: payload, expiresAt: Date.now() + CACHE_TTL_SECONDS * 1000 };

  try {
    await cacheSet(PROJECT_CATEGORIES_TREE_CACHE_KEY, payload, CACHE_TTL_SECONDS);
  } catch {
    // Non-fatal
  }

  return payload;
}

export async function projectCategoriesRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate];

  app.get('/tree', { preHandler }, async (_req: FastifyRequest, reply: FastifyReply) => {
    const tree = await getProjectCategoriesTree();
    return sendSuccess(reply, tree, 'Project categories tree retrieved');
  });

  app.get('/unit-types', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const q = parseOrThrow(unitTypesQuerySchema, req.query ?? {});
    const ids = (q.sub_category_ids ?? '')
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n > 0);

    const qb = db('project_unit_types')
      .where({ is_active: true })
      .orderBy('sort_order', 'asc')
      .orderBy('id', 'asc')
      .select('id', 'sub_category_id', 'code', 'name', 'sort_order');
    if (ids.length > 0) qb.whereIn('sub_category_id', ids);

    const rows = (await qb) as Array<Record<string, unknown>>;
    const seen = new Set<string>();
    const unique: Array<{ id: number; sub_category_id: number; code: string; name: string }> = [];
    for (const r of rows) {
      const name = String(r.name);
      if (seen.has(name)) continue;
      seen.add(name);
      unique.push({
        id: Number(r.id),
        sub_category_id: Number(r.sub_category_id),
        code: String(r.code),
        name,
      });
    }
    return sendSuccess(reply, { unit_types: unique }, 'Unit types retrieved');
  });

  app.get('/:id/sub-categories', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(categoryIdParamSchema, req.params);
    const rows = await db('project_sub_categories')
      .where({ category_id: id, is_active: true })
      .orderBy('sort_order', 'asc')
      .orderBy('id', 'asc')
      .select('id', 'code', 'name', 'sort_order', 'field_config');

    return sendSuccess(
      reply,
      {
        sub_categories: (rows as Array<Record<string, unknown>>).map((s) => ({
          id: Number(s.id),
          code: String(s.code),
          name: String(s.name),
          sort_order: Number(s.sort_order ?? 0),
          field_config: s.field_config,
        })),
      },
      'Sub-categories retrieved',
    );
  });
}
