import { withTransaction } from '../../core/database/index.js';
import { ConflictError, NotFoundError, ValidationError } from '../../core/errors/index.js';
import { cacheInvalidatePattern } from '../../core/redis/index.js';
import { logger } from '../../core/logger/index.js';
import {
  citiesRepository,
  type CitiesRepository,
  type CityDto,
} from './cities.repository.js';
import type {
  BulkCreateCitiesInput,
  CreateCityInput,
  ListCitiesQuery,
  UpdateCityInput,
} from './cities.schema.js';

export interface RequestActorMeta {
  userId: number | null;
  ipAddress?: string;
  userAgent?: string;
}

function generateSlug(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function hasActiveData(city: CityDto): boolean {
  return (
    city.stats.active_partners > 0 ||
    city.stats.active_builders > 0 ||
    city.stats.active_projects > 0
  );
}

async function invalidateDashboardCaches(): Promise<void> {
  try {
    await cacheInvalidatePattern('dashboard:super_admin:*');
  } catch (err) {
    logger.warn({ err }, 'Failed to invalidate dashboard cache after city change');
  }
}

export class CitiesService {
  constructor(private readonly repo: CitiesRepository = citiesRepository) {}

  listStates() {
    return this.repo.listStates();
  }

  listCityAdmins() {
    return this.repo.listCityAdmins();
  }

  listCities(query: ListCitiesQuery) {
    return this.repo.listCities(query);
  }

  async getCityDetail(id: number) {
    const city = await this.repo.findCityById(id);
    if (!city) throw new NotFoundError('City not found');
    const auditLogs = await this.repo.getCityAuditLogs(id);
    return { city, audit_logs: auditLogs };
  }

  async createCity(input: CreateCityInput, actor: RequestActorMeta): Promise<CityDto> {
    const city = await withTransaction(async (trx) => {
      const state = await this.repo.findStateById(input.state_id, trx);
      if (!state) throw new ValidationError('Selected state does not exist');

      const dup = await this.repo.findDuplicateCity(state.id, input.name, undefined, trx);
      if (dup) {
        throw new ConflictError(`"${input.name}" already exists in ${state.name}`);
      }

      if (input.city_admin_id !== null) {
        const admin = await this.repo.findAdminUser(input.city_admin_id, trx);
        if (!admin) throw new ValidationError('Selected city admin does not exist');
        if (admin.city_id !== null) {
          throw new ConflictError('Selected city admin is already assigned to another city');
        }
      }

      const cityId = await this.repo.insertCity(
        {
          state_id: state.id,
          name: input.name,
          slug: generateSlug(input.name),
          city_admin_id: input.city_admin_id,
          status: input.status,
          created_by: actor.userId,
        },
        trx,
      );

      if (input.city_admin_id !== null) {
        await this.repo.setUserCityId(input.city_admin_id, cityId, trx);
      }

      await this.repo.writeAuditLog(
        {
          user_id: actor.userId,
          entity_id: cityId,
          action: 'create',
          old_value: null,
          new_value: {
            name: input.name,
            state_id: state.id,
            status: input.status,
            city_admin_id: input.city_admin_id,
            summary: `Created city ${input.name} (${state.code})`,
          },
          ip_address: actor.ipAddress,
          user_agent: actor.userAgent,
        },
        trx,
      );

      const created = await this.repo.findCityById(cityId, trx);
      if (!created) throw new Error('Failed to load created city');
      return created;
    });

    await invalidateDashboardCaches();
    return city;
  }

  async updateCity(id: number, input: UpdateCityInput, actor: RequestActorMeta): Promise<CityDto> {
    const updated = await withTransaction(async (trx) => {
      const existing = await this.repo.findCityById(id, trx);
      if (!existing) throw new NotFoundError('City not found');
      if (existing.is_deleted) throw new ConflictError('Cannot modify a deleted city');

      const patch: Parameters<CitiesRepository['updateCity']>[1] = {};
      const summaries: string[] = [];

      if (input.name !== undefined && input.name !== existing.name) {
        const dup = await this.repo.findDuplicateCity(existing.state.id, input.name, id, trx);
        if (dup) {
          throw new ConflictError(`"${input.name}" already exists in ${existing.state.name}`);
        }
        patch.name = input.name;
        patch.slug = generateSlug(input.name);
        summaries.push(`Renamed ${existing.name} → ${input.name}`);
      }

      if (input.status !== undefined && input.status !== existing.status) {
        if (input.status === 'inactive' && hasActiveData(existing)) {
          throw new ConflictError(
            'Cannot deactivate city with active partners, builders, or projects',
          );
        }
        patch.status = input.status;
        summaries.push(`Status changed: ${existing.status} → ${input.status}`);
      }

      if (Object.keys(patch).length > 0) {
        await this.repo.updateCity(id, patch, trx);
        await this.repo.writeAuditLog(
          {
            user_id: actor.userId,
            entity_id: id,
            action: 'update',
            old_value: { name: existing.name, status: existing.status },
            new_value: { ...patch, summary: summaries.join('; ') },
            ip_address: actor.ipAddress,
            user_agent: actor.userAgent,
          },
          trx,
        );
      }

      const fresh = await this.repo.findCityById(id, trx);
      if (!fresh) throw new NotFoundError('City not found');
      return fresh;
    });

    await invalidateDashboardCaches();
    return updated;
  }

  async softDeleteCity(id: number, actor: RequestActorMeta): Promise<CityDto> {
    const deleted = await withTransaction(async (trx) => {
      const existing = await this.repo.findCityById(id, trx);
      if (!existing) throw new NotFoundError('City not found');
      if (existing.is_deleted) return existing;

      if (hasActiveData(existing)) {
        throw new ConflictError('Cannot delete city with active partners, builders, or projects');
      }

      if (existing.city_admin_id !== null) {
        await this.repo.setUserCityId(existing.city_admin_id, null, trx);
      }

      await this.repo.updateCity(
        id,
        { deleted_at: new Date(), status: 'inactive', city_admin_id: null },
        trx,
      );

      await this.repo.writeAuditLog(
        {
          user_id: actor.userId,
          entity_id: id,
          action: 'delete',
          old_value: { status: existing.status, city_admin_id: existing.city_admin_id },
          new_value: {
            is_deleted: true,
            summary: `Soft-deleted city ${existing.name}`,
          },
          ip_address: actor.ipAddress,
          user_agent: actor.userAgent,
        },
        trx,
      );

      const fresh = await this.repo.findCityById(id, trx);
      if (!fresh) throw new NotFoundError('City not found');
      return fresh;
    });

    await invalidateDashboardCaches();
    return deleted;
  }

  async restoreCity(id: number, actor: RequestActorMeta): Promise<CityDto> {
    const restored = await withTransaction(async (trx) => {
      const existing = await this.repo.findCityById(id, trx);
      if (!existing) throw new NotFoundError('City not found');

      await this.repo.updateCity(id, { deleted_at: null, status: 'active' }, trx);

      await this.repo.writeAuditLog(
        {
          user_id: actor.userId,
          entity_id: id,
          action: 'restore',
          old_value: { is_deleted: true },
          new_value: { is_deleted: false, status: 'active', summary: `Restored city ${existing.name}` },
          ip_address: actor.ipAddress,
          user_agent: actor.userAgent,
        },
        trx,
      );

      const fresh = await this.repo.findCityById(id, trx);
      if (!fresh) throw new NotFoundError('City not found');
      return fresh;
    });

    await invalidateDashboardCaches();
    return restored;
  }

  async assignAdmin(id: number, adminId: number, actor: RequestActorMeta): Promise<CityDto> {
    const updated = await withTransaction(async (trx) => {
      const city = await this.repo.findCityById(id, trx);
      if (!city) throw new NotFoundError('City not found');
      if (city.is_deleted) throw new ConflictError('Cannot assign admin to a deleted city');

      const admin = await this.repo.findAdminUser(adminId, trx);
      if (!admin) throw new ValidationError('Selected city admin does not exist');
      if (admin.city_id !== null && admin.city_id !== id) {
        throw new ConflictError(`${admin.name} is already assigned to another city`);
      }

      if (city.city_admin_id !== null && city.city_admin_id !== adminId) {
        await this.repo.setUserCityId(city.city_admin_id, null, trx);
      }

      await this.repo.updateCity(id, { city_admin_id: adminId }, trx);
      await this.repo.setUserCityId(adminId, id, trx);

      await this.repo.writeAuditLog(
        {
          user_id: actor.userId,
          entity_id: id,
          action: 'assign_admin',
          old_value: { city_admin_id: city.city_admin_id },
          new_value: {
            city_admin_id: adminId,
            summary: `Assigned ${admin.name} as City Admin`,
          },
          ip_address: actor.ipAddress,
          user_agent: actor.userAgent,
        },
        trx,
      );

      const fresh = await this.repo.findCityById(id, trx);
      if (!fresh) throw new NotFoundError('City not found');
      return fresh;
    });

    await invalidateDashboardCaches();
    return updated;
  }

  async unassignAdmin(id: number, actor: RequestActorMeta): Promise<CityDto> {
    const updated = await withTransaction(async (trx) => {
      const city = await this.repo.findCityById(id, trx);
      if (!city) throw new NotFoundError('City not found');

      if (city.city_admin_id !== null) {
        await this.repo.setUserCityId(city.city_admin_id, null, trx);
      }

      await this.repo.updateCity(id, { city_admin_id: null }, trx);

      await this.repo.writeAuditLog(
        {
          user_id: actor.userId,
          entity_id: id,
          action: 'unassign_admin',
          old_value: { city_admin_id: city.city_admin_id },
          new_value: { city_admin_id: null, summary: 'Unassigned City Admin' },
          ip_address: actor.ipAddress,
          user_agent: actor.userAgent,
        },
        trx,
      );

      const fresh = await this.repo.findCityById(id, trx);
      if (!fresh) throw new NotFoundError('City not found');
      return fresh;
    });

    await invalidateDashboardCaches();
    return updated;
  }

  async bulkCreate(input: BulkCreateCitiesInput, actor: RequestActorMeta) {
    const result = await withTransaction(async (trx) => {
      let created = 0;
      let skipped = 0;

      for (const row of input.rows) {
        const state = await this.repo.findStateById(row.state_id, trx);
        if (!state) {
          skipped += 1;
          continue;
        }
        const dup = await this.repo.findDuplicateCity(state.id, row.name, undefined, trx);
        if (dup) {
          skipped += 1;
          continue;
        }

        const cityId = await this.repo.insertCity(
          {
            state_id: state.id,
            name: row.name,
            slug: generateSlug(row.name),
            city_admin_id: null,
            status: row.status,
            created_by: actor.userId,
          },
          trx,
        );

        await this.repo.writeAuditLog(
          {
            user_id: actor.userId,
            entity_id: cityId,
            action: 'bulk_create',
            old_value: null,
            new_value: {
              name: row.name,
              state_id: state.id,
              status: row.status,
              summary: `Bulk-created city ${row.name} (${state.code})`,
            },
            ip_address: actor.ipAddress,
            user_agent: actor.userAgent,
          },
          trx,
        );
        created += 1;
      }

      return { created, skipped };
    });

    await invalidateDashboardCaches();
    return result;
  }
}

export const citiesService = new CitiesService();
