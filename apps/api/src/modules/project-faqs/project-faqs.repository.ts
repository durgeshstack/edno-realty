import { db } from '../../core/database/index.js';
import type { ListFaqsQuery } from './project-faqs.schema.js';
import type { ProjectFaqAnswerRole, ProjectFaqRow, ProjectFaqStatus } from './project-faqs.types.js';

function baseSelect() {
  return db('project_faqs as f')
    .join('projects as p', 'p.id', 'f.project_id')
    .join('cities as c', 'c.id', 'f.city_id')
    .join('builders as b', 'b.id', 'f.builder_id')
    .select<ProjectFaqRow[]>(
      'f.*',
      'p.name as project_name',
      'c.name as city_name',
      'b.name as builder_name',
    );
}

export async function findPublicFaqsByProject(projectId: number): Promise<ProjectFaqRow[]> {
  return db('project_faqs')
    .where({ project_id: projectId, status: 'answered', is_public: true })
    .orderBy([{ column: 'answered_at', order: 'desc' }, { column: 'id', order: 'desc' }])
    .select<ProjectFaqRow[]>('*');
}

export async function findFaqById(id: number): Promise<ProjectFaqRow | undefined> {
  return baseSelect().where('f.id', id).first();
}

export async function findFaqsForBuilder(
  builderId: number,
  query: ListFaqsQuery,
): Promise<ProjectFaqRow[]> {
  const qb = baseSelect().where('f.builder_id', builderId);
  if (query.status && query.status !== 'all') qb.where('f.status', query.status);
  if (query.project_id) qb.where('f.project_id', query.project_id);
  return qb.orderByRaw(
    "CASE WHEN f.status = 'pending' THEN 0 ELSE 1 END ASC, f.created_at DESC",
  );
}

export async function findFaqsForAdmin(
  cityId: number | null,
  query: ListFaqsQuery,
): Promise<ProjectFaqRow[]> {
  const qb = baseSelect();
  if (cityId !== null) qb.where('f.city_id', cityId);
  if (query.status && query.status !== 'all') qb.where('f.status', query.status);
  if (query.project_id) qb.where('f.project_id', query.project_id);
  return qb.orderByRaw(
    "CASE WHEN f.status = 'pending' THEN 0 ELSE 1 END ASC, f.created_at DESC",
  );
}

export async function insertProjectFaq(payload: {
  project_id: number;
  city_id: number;
  builder_id: number;
  customer_id: number | null;
  asker_name: string;
  asker_email: string;
  asker_mobile: string | null;
  question: string;
}): Promise<number> {
  const [inserted] = await db('project_faqs')
    .insert({ ...payload, status: 'pending', is_public: true })
    .returning<{ id: string | number }[]>('id');
  return Number(inserted!.id);
}

export async function updateProjectFaq(
  id: number,
  payload: {
    answer?: string | null;
    answered_by_type?: ProjectFaqAnswerRole | null;
    answered_by_id?: number | null;
    answered_by_name?: string | null;
    answered_at?: Date | null;
    status?: ProjectFaqStatus;
    is_public?: boolean;
  },
): Promise<void> {
  await db('project_faqs')
    .where('id', id)
    .update({ ...payload, updated_at: db.fn.now() });
}
