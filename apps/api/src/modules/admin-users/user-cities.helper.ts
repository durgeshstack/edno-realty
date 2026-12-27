import type { Knex } from 'knex';
import type { CallCenterSystemRoleSlug } from '@real-estate/shared';
import { AppError, BadRequestError } from '../../core/errors/index.js';
import { db } from '../../core/database/index.js';

export interface UserCityRef {
  id: number;
  name: string;
  state_code: string | null;
}

export async function getUserCities(
  dbOrTrx: Knex | Knex.Transaction = db,
  userId: number,
): Promise<UserCityRef[]> {
  const rows = await dbOrTrx('user_cities as uc')
    .join('cities as c', 'c.id', 'uc.city_id')
    .leftJoin('states as s', 's.id', 'c.state_id')
    .where('uc.user_id', userId)
    .whereNull('c.deleted_at')
    .orderBy('c.name', 'asc')
    .select('c.id', 'c.name', 's.code as state_code');

  return rows.map((r) => ({
    id: Number(r.id),
    name: String(r.name),
    state_code: r.state_code ? String(r.state_code) : null,
  }));
}

export async function getUserCityIds(
  dbOrTrx: Knex | Knex.Transaction = db,
  userId: number,
): Promise<number[]> {
  const rows = await dbOrTrx('user_cities as uc')
    .join('cities as c', 'c.id', 'uc.city_id')
    .where('uc.user_id', userId)
    .whereNull('c.deleted_at')
    .where('c.status', 'active')
    .select('uc.city_id');

  return Array.from(new Set(rows.map((r) => Number(r.city_id))));
}

export async function getUsersCitiesMap(
  dbOrTrx: Knex | Knex.Transaction,
  userIds: number[],
): Promise<Map<number, UserCityRef[]>> {
  const map = new Map<number, UserCityRef[]>();
  if (userIds.length === 0) return map;

  const rows = await dbOrTrx('user_cities as uc')
    .join('cities as c', 'c.id', 'uc.city_id')
    .leftJoin('states as s', 's.id', 'c.state_id')
    .whereIn('uc.user_id', userIds)
    .whereNull('c.deleted_at')
    .orderBy('c.name', 'asc')
    .select('uc.user_id', 'c.id', 'c.name', 's.code as state_code');

  for (const r of rows) {
    const uid = Number(r.user_id);
    const list = map.get(uid) ?? [];
    list.push({
      id: Number(r.id),
      name: String(r.name),
      state_code: r.state_code ? String(r.state_code) : null,
    });
    map.set(uid, list);
  }
  return map;
}

export async function replaceUserCities(
  trx: Knex.Transaction,
  userId: number,
  cityIds: number[],
): Promise<void> {
  const uniqueIds = Array.from(new Set(cityIds));
  await trx('user_cities').where({ user_id: userId }).delete();
  if (uniqueIds.length > 0) {
    await trx('user_cities').insert(
      uniqueIds.map((cityId) => ({
        user_id: userId,
        city_id: cityId,
      })),
    );
  }
}

export async function assertCitiesExist(
  trx: Knex | Knex.Transaction,
  cityIds: number[],
): Promise<Array<{ id: number; name: string }>> {
  const uniqueIds = Array.from(new Set(cityIds));
  if (uniqueIds.length === 0) {
    throw new BadRequestError('At least one city must be assigned');
  }

  const rows = await trx('cities')
    .whereIn('id', uniqueIds)
    .where({ status: 'active' })
    .whereNull('deleted_at')
    .select('id', 'name');

  if (rows.length !== uniqueIds.length) {
    const foundSet = new Set(rows.map((r) => Number(r.id)));
    const missing = uniqueIds.filter((id) => !foundSet.has(id));
    throw new BadRequestError(`Invalid or inactive city ID(s): ${missing.join(', ')}`);
  }

  return rows.map((r) => ({ id: Number(r.id), name: String(r.name) }));
}

export async function assertExecutiveCitiesSubsetOfManager(
  trx: Knex | Knex.Transaction,
  managerId: number,
  executiveCityIds: number[],
): Promise<{ managerName: string; managerCityIds: number[] }> {
  const uniqueExecCities = Array.from(new Set(executiveCityIds));
  if (uniqueExecCities.length === 0) {
    throw new BadRequestError('At least one city must be assigned to the executive');
  }

  const manager = await trx('users')
    .where({ id: managerId })
    .whereNull('deleted_at')
    .select('id', 'first_name', 'last_name', 'role_slug', 'status')
    .first();

  if (!manager || manager.status !== 'active') {
    throw new BadRequestError('Assigned Call Center Manager not found or is not active');
  }
  if (String(manager.role_slug) !== 'call_center_manager') {
    throw new BadRequestError('Assigned manager must have the call_center_manager role');
  }

  const managerCityIds = await getUserCityIds(trx, managerId);
  const managerCitySet = new Set(managerCityIds);

  const invalidCityIds = uniqueExecCities.filter((id) => !managerCitySet.has(id));
  if (invalidCityIds.length > 0) {
    const cityRows = await trx('cities')
      .whereIn('id', invalidCityIds)
      .select('id', 'name');
    const nameMap = new Map(cityRows.map((c) => [Number(c.id), String(c.name)]));
    const invalidLabels = invalidCityIds.map((id) => nameMap.get(id) ?? `#${id}`);

    throw new BadRequestError(
      `Executive cities must be a subset of the assigned Call Center Manager's cities. Invalid city(s): ${invalidLabels.join(', ')}`,
      invalidCityIds.map((id) => ({
        field: 'city_ids',
        message: `${nameMap.get(id) ?? `City #${id}`} is not assigned to the selected manager`,
      })),
    );
  }

  return {
    managerName: `${String(manager.first_name ?? '')} ${String(manager.last_name ?? '')}`.trim(),
    managerCityIds,
  };
}

export async function assertManagerCityRemovalAllowed(
  trx: Knex | Knex.Transaction,
  managerId: number,
  newCityIds: number[],
): Promise<void> {
  const newCitySet = new Set(newCityIds);

  const executives = await trx('users')
    .where({ manager_id: managerId, role_slug: 'call_center_executive' })
    .whereNull('deleted_at')
    .whereNot('status', 'deleted')
    .select('id', 'employee_code', 'first_name', 'last_name');

  if (executives.length === 0) return;

  const execIds = executives.map((e) => Number(e.id));
  const execCities = await trx('user_cities as uc')
    .join('cities as c', 'c.id', 'uc.city_id')
    .whereIn('uc.user_id', execIds)
    .select('uc.user_id', 'c.id as city_id', 'c.name as city_name');

  const execMap = new Map(
    executives.map((e) => [
      Number(e.id),
      {
        id: Number(e.id),
        employee_code: String(e.employee_code ?? ''),
        name: `${String(e.first_name ?? '')} ${String(e.last_name ?? '')}`.trim(),
      },
    ]),
  );

  const conflicts: Array<{
    executive_id: number;
    employee_code: string;
    name: string;
    cities: string[];
  }> = [];

  const byExec = new Map<number, string[]>();
  for (const row of execCities) {
    const cid = Number(row.city_id);
    if (!newCitySet.has(cid)) {
      const uid = Number(row.user_id);
      const list = byExec.get(uid) ?? [];
      list.push(String(row.city_name));
      byExec.set(uid, list);
    }
  }

  for (const [uid, cityNames] of byExec.entries()) {
    const info = execMap.get(uid);
    if (info) {
      conflicts.push({
        executive_id: info.id,
        employee_code: info.employee_code,
        name: info.name,
        cities: cityNames,
      });
    }
  }

  if (conflicts.length > 0) {
    const summary = conflicts
      .map((c) => `${c.name} (${c.employee_code}): ${c.cities.join(', ')}`)
      .join('; ');
    throw new AppError(
      `Cannot remove city(s) still assigned to direct-report Call Center Executives. Reassign or update them first: ${summary}`,
      {
        statusCode: 409,
        code: 'manager_city_in_use',
        errors: conflicts.map((c) => ({
          field: 'city_ids',
          message: `${c.name} (${c.employee_code}) is assigned to ${c.cities.join(', ')}`,
        })),
      },
    );
  }
}

export async function findCallCenterUsersInCity(
  trx: Knex | Knex.Transaction,
  cityId: number,
  roles: CallCenterSystemRoleSlug[] = ['call_center_executive', 'call_center_manager'],
): Promise<number[]> {
  const rows = await trx('users as u')
    .join('user_cities as uc', 'uc.user_id', 'u.id')
    .where('uc.city_id', cityId)
    .where('u.status', 'active')
    .whereIn('u.role_slug', roles)
    .whereNull('u.deleted_at')
    .distinct('u.id');

  return rows.map((r) => Number(r.id));
}
